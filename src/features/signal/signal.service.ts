import prisma from '../../core/config/db';
import { publisher } from '../../core/config/redis';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import { validate } from '../../utils/validate';
import logger from '../../core/config/logger';
import { ensurePermission } from '../../core/services/permission.service';
import {
  createSignalCommandSchema,
  getSignalHistoryRequestSchema,
  updateSignalCommandSchema,
} from './signal.schema';
import {
  OrderSource,
  OrderType,
  Position,
  PositionMode,
  PositionSide,
  PositionStatus,
  Prisma,
  NotificationTopic,
} from '@prisma/client';
import { createOrder } from '../leverage/order/order.service';
import { closeAllPositions } from '../leverage/position/position.service';
import { withDrawFunds } from '../wallet/wallet.service';
import { sendRewardEvent } from '../reward/reward.queue';
import { sendNotificationEventBulk } from '../notification/notification.queue';
import { Decimal } from '@prisma/client/runtime/library';
import { decodeCursor, encodeCursor } from '../../utils/keyset-helpers';
import {
  ensureSignalCycleForSignal,
  ensureSignalCycleFromCurrentSignal,
  finalizeSession,
  createSession,
  computeTargetForUser,
  getPriceSafe,
  addSnapshot,
  closeCycle,
  normalizeSignalAssets,
} from './signal.cycle.service';
import { recordActivity, getProgress } from './signal.progress.service';

const CASH_SYMBOLS = new Set(['USDT', 'USD', 'CASH']);

type ExecuteRule = {
  label: string;
  cohort: 'BEFORE_CUTOFF' | 'AFTER_CUTOFF' | 'NO_SESSION' | 'ALL';
  cutoffDate?: string;
  action: 'APPLY_DISPLAYED' | 'OVERRIDE_ASSETS' | 'BLOCK';
  overrideAssets?: { symbol: string; percentage: number }[];
  blockMessage?: string;
};

type ApplyResult = {
  symbol: string;
  status: 'OPENED' | 'SCALED' | 'LINKED' | 'FAILED';
  orderId?: string;
  positionId?: string;
  amountUsd?: string;
  error?: unknown;
};

const linkPositionToSession = async (positionId: string, sessionId: string) => {
  await prisma.position.update({
    where: { id: positionId },
    data: { signalSessionId: sessionId },
  });
};

const openSignalOrder = async (params: {
  userId: string;
  symbol: string;
  marginUsd: number;
  sessionId: string;
}) => {
  const order = await createOrder({
    userId: params.userId,
    symbol: params.symbol,
    side: PositionSide.LONG,
    type: OrderType.MARKET,
    mode: PositionMode.MARKET,
    leverage: 1,
    marginUsd: params.marginUsd.toString(),
    source: OrderSource.SIGNAL,
  });

  const position = await prisma.position.findUnique({
    where: { orderId: order.id },
  });

  if (position) {
    await linkPositionToSession(position.id, params.sessionId);
  }

  return { order, position };
};

const increaseSignalPositionMargin = async (params: {
  userId: string;
  position: Position;
  addMarginUsd: Decimal;
  sessionId: string;
}) => {
  const marketPrice = await getPriceSafe(params.position.symbol);

  await prisma.$transaction(async tx => {
    const current = await tx.position.findFirst({
      where: {
        id: params.position.id,
        userId: params.userId,
        status: PositionStatus.OPEN,
        source: OrderSource.SIGNAL,
      },
    });

    if (!current) {
      throw new HttpError(409, 'Position state changed; cannot scale', undefined, 'POSITION_STATE_CHANGED');
    }

    await withDrawFunds(tx, {
      userId: params.userId,
      amount: params.addMarginUsd,
      source: 'BALANCE',
      pool: 'MAIN',
    });

    const leverage = new Decimal(current.leverage);
    const oldQty = current.marginUsd.mul(leverage).div(current.entryPrice);
    const addQty = params.addMarginUsd.mul(leverage).div(marketPrice);
    const newQty = oldQty.plus(addQty);

    const newEntryPrice = newQty.gt(0)
      ? current.entryPrice.mul(oldQty).plus(marketPrice.mul(addQty)).div(newQty)
      : current.entryPrice;

    const newMargin = current.marginUsd.plus(params.addMarginUsd);

    await tx.position.update({
      where: { id: current.id },
      data: {
        signalSessionId: params.sessionId,
        marginUsd: newMargin,
        sizeUsd: newMargin.mul(leverage),
        entryPrice: newEntryPrice,
      },
    });
  });
};

const reconcileSignalPositions = async (params: {
  userId: string;
  sessionId: string;
  targetMargins: Map<string, number>;
}) => {
  const openPositions = await prisma.position.findMany({
    where: {
      userId: params.userId,
      status: PositionStatus.OPEN,
      source: OrderSource.SIGNAL,
    },
  });

  const bySymbol = new Map<string, Position>();
  for (const pos of openPositions) {
    if (!bySymbol.has(pos.symbol)) {
      bySymbol.set(pos.symbol, pos);
    }
  }

  const results: ApplyResult[] = [];
  let addedMarginUsd = new Decimal(0);

  for (const [symbol, targetMargin] of params.targetMargins.entries()) {
    const existing = bySymbol.get(symbol);

    try {
      if (!existing) {
        const opened = await openSignalOrder({
          userId: params.userId,
          symbol,
          marginUsd: targetMargin,
          sessionId: params.sessionId,
        });
        addedMarginUsd = addedMarginUsd.plus(targetMargin);
        results.push({
          symbol,
          status: 'OPENED',
          orderId: opened.order.id,
          positionId: opened.position?.id,
          amountUsd: targetMargin.toString(),
        });
        continue;
      }

      if (!existing.signalSessionId || existing.signalSessionId !== params.sessionId) {
        await linkPositionToSession(existing.id, params.sessionId);
        results.push({
          symbol,
          status: 'LINKED',
          positionId: existing.id,
          amountUsd: '0',
        });
      }

      const delta = new Decimal(targetMargin).minus(existing.marginUsd);
      if (delta.gt(0)) {
        await increaseSignalPositionMargin({
          userId: params.userId,
          position: existing,
          addMarginUsd: delta,
          sessionId: params.sessionId,
        });
        addedMarginUsd = addedMarginUsd.plus(delta);
        results.push({
          symbol,
          status: 'SCALED',
          positionId: existing.id,
          amountUsd: delta.toFixed(0, Decimal.ROUND_DOWN),
        });
      }
    } catch (error) {
      logger.error('signal.apply.asset_failed', {
        symbol,
        error,
        targetMargin,
      });
      results.push({ symbol, status: 'FAILED', error });
    }
  }

  return { results, addedMarginUsd };
};


export const createSignal = async (data: unknown) => {
  try {
    const parsed = validate(createSignalCommandSchema, data);
    logger.debug('signal.create.start', { data: parsed });
    ensurePermission('signal/CREATE', { allowRoles: ['ADMIN'] });

    const { assets, ...signalData } = parsed;

    const result = await prisma.signal.create({
      data: {
        ...signalData,
        assets: {
          create: assets,
        },
      },
      include: {
        assets: true,
      },
    });

    await ensureSignalCycleForSignal(result);

    logger.info('signal.create.success', { signalId: result.id });

    // Find all users who should be notified (example: just fetch active sessions or all users realistically, but here we query latest 1000 for safety to not OOM)
    const activeSessions = await prisma.userSignalSession.findMany({
      where: { status: 'OPEN' },
      select: { userId: true },
    });

    if (activeSessions.length > 0) {
      const payloads = activeSessions.map(session => ({
        userId: session.userId,
        topic: NotificationTopic.SIGNAL,
        templateKey: 'signal_created',
        data: {
          marketTrend: result.marketTrend ?? 'N/A',
        },
      }));
      sendNotificationEventBulk(payloads).catch(err => logger.error('signal.create.notif.failed', { err }));
    }

    // Socket.IO broadcast: signal created
    publisher.publish('signal:update', JSON.stringify({
      type: 'CREATED',
      signalId: result.id,
      ts: new Date().toISOString(),
    })).catch(err => logger.error('signal.create.socket.failed', { err }));

    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Signal');
  }
};

export const updateCurrentSignal = async (data: unknown) => {
  try {
    const parsed = validate(updateSignalCommandSchema, data);
    logger.debug('signal.update.start', { data: parsed });
    ensurePermission('signal/CREATE', { allowRoles: ['ADMIN'] });

    const currentSignal = await prisma.signal.findFirst({
      orderBy: { createdAt: 'desc' },
      include: { assets: true },
    });

    if (!currentSignal) {
      throw new HttpError(404, 'No active signal found to update.');
    }

    const { assets, ...signalData } = parsed;

    // Check if there are keys to update
    if (Object.keys(signalData).length === 0 && !assets) {
      return currentSignal;
    }

    const result = await prisma.$transaction(async (tx) => {
      // 1. Update text/prob data on Signal
      const updatedSignal = await tx.signal.update({
        where: { id: currentSignal.id },
        data: signalData,
        include: { assets: true },
      });

      // 2. If assets changed, delete old assets and recreate, then ensure new cycle hash.
      if (assets) {
        await tx.signalAsset.deleteMany({
          where: { signalId: updatedSignal.id },
        });

        await tx.signalAsset.createMany({
          data: assets.map((a) => ({
            ...a,
            signalId: updatedSignal.id,
          })),
        });

        const reloadedSignal = await tx.signal.findUniqueOrThrow({
          where: { id: updatedSignal.id },
          include: { assets: true },
        });

        return reloadedSignal;
      }

      return updatedSignal;
    });

    // If assets changed, it might rotate the ongoing positions to a new cycle hash internally via our helper
    if (assets) {
      await ensureSignalCycleForSignal(result);
    }

    // Record snapshot for the open cycle on every update
    const openCycle = await prisma.signalCycle.findFirst({
      where: { status: 'OPEN' },
      orderBy: { startedAt: 'desc' },
      select: { id: true },
    });
    if (openCycle) {
      await addSnapshot(openCycle.id, result);
    }

    logger.info('signal.update.success', { signalId: result.id });

    // Broadcast update notification to followers
    const activeSessions = await prisma.userSignalSession.findMany({
      where: { status: 'OPEN' },
      select: { userId: true },
    });

    if (activeSessions.length > 0) {
      const payloads = activeSessions.map(session => ({
        userId: session.userId,
        topic: NotificationTopic.SIGNAL,
        templateKey: 'signal_updated',
        data: {
          marketTrend: result.marketTrend ?? 'N/A',
        },
      }));
      sendNotificationEventBulk(payloads).catch(err => logger.error('signal.update.notif.failed', { err }));
    }

    // Socket.IO broadcast: signal updated
    publisher.publish('signal:update', JSON.stringify({
      type: 'UPDATED',
      signalId: result.id,
      ts: new Date().toISOString(),
    })).catch(err => logger.error('signal.update.socket.failed', { err }));

    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'SignalUpdate');
  }
};

export const getCurrentSignal = async () => {
  try {
    ensurePermission('signal/READ', { allowRoles: ['ADMIN', 'USER'] });
    logger.debug('signal.get.current.start');
    const result = await prisma.signal.findFirst({
      orderBy: {
        createdAt: 'desc',
      },
      include: {
        assets: true,
      },
    });
    if (!result) throw new HttpError(404, 'Signal not found');
    logger.info('signal.get.current.success', { signalId: result.id });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Signal');
  }
};

export const getSignalHistory = async (userId: string, query: unknown) => {
  try {
    ensurePermission('signal/READ', { ownerId: userId, allowRoles: ['USER', 'ADMIN'] });

    const parsed = validate(getSignalHistoryRequestSchema, { query }).query;

    const where: Prisma.SignalCycleWhereInput = {};

    if (parsed.from || parsed.to) {
      where.startedAt = {
        ...(parsed.from ? { gte: new Date(parsed.from) } : {}),
        ...(parsed.to ? { lte: new Date(parsed.to) } : {}),
      };
    }

    if (!parsed.includeCurrent) {
      where.status = 'CLOSED';
    }

    const cursorPayload = decodeCursor<{ startedAt: string; id: string }>(parsed.cursor);
    if (cursorPayload) {
      const startedAt = new Date(cursorPayload.startedAt);
      where.OR = [
        { startedAt: { lt: startedAt } },
        {
          AND: [{ startedAt }, { id: { lt: cursorPayload.id } }],
        },
      ];
    }

    const take = parsed.limit + 1;
    const rows = await prisma.signalCycle.findMany({
      where,
      include: {
        assets: true,
        snapshots: { orderBy: { createdAt: 'asc' } },
      },
      orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
      take,
    });

    const hasMore = rows.length > parsed.limit;
    const data = hasMore ? rows.slice(0, parsed.limit) : rows;

    const last = data[data.length - 1];
    const nextCursor = hasMore && last
      ? encodeCursor({
          startedAt: last.startedAt.toISOString(),
          id: last.id,
        })
      : undefined;

    return {
      data,
      cursor: nextCursor,
      limit: parsed.limit,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'SignalHistory');
  }
};

export const getSignalCards = async (userId: string, query: unknown) => {
  try {
    ensurePermission('signal/READ', { ownerId: userId, allowRoles: ['USER', 'ADMIN'] });

    const parsed = validate(getSignalHistoryRequestSchema, { query }).query;

    const where: Prisma.UserSignalSessionWhereInput = {
      userId,
      ...(parsed.includeCurrent ? {} : { status: 'CLOSED' }),
    };

    if (parsed.from || parsed.to) {
      where.playerEntryAt = {
        ...(parsed.from ? { gte: new Date(parsed.from) } : {}),
        ...(parsed.to ? { lte: new Date(parsed.to) } : {}),
      };
    }

    const cursorPayload = decodeCursor<{ playerEntryAt: string; id: string }>(parsed.cursor);
    if (cursorPayload) {
      const playerEntryAt = new Date(cursorPayload.playerEntryAt);
      where.OR = [
        { playerEntryAt: { lt: playerEntryAt } },
        {
          AND: [{ playerEntryAt }, { id: { lt: cursorPayload.id } }],
        },
      ];
    }

    const take = parsed.limit + 1;
    const rows = await prisma.userSignalSession.findMany({
      where,
      include: {
        cycle: {
          include: {
            assets: true,
          },
        },
      },
      orderBy: [{ playerEntryAt: 'desc' }, { id: 'desc' }],
      take,
    });

    const hasMore = rows.length > parsed.limit;
    const data = hasMore ? rows.slice(0, parsed.limit) : rows;

    const last = data[data.length - 1];
    const nextCursor = hasMore && last
      ? encodeCursor({
          playerEntryAt: last.playerEntryAt.toISOString(),
          id: last.id,
        })
      : undefined;

    return {
      data: data.map(card => ({
        id: card.id,
        status: card.status,
        entryAt: card.playerEntryAt,
        exitAt: card.playerExitAt,
        officialEntryAt: card.officialEntryAt,
        officialExitAt: card.officialExitAt,
        officialPnlPercent: card.officialPnlPercent,
        playerPnlPercent: card.playerPnlPercent,
        cycleId: card.cycleId,
        assets: card.cycle.assets.map(asset => ({
          symbol: asset.symbol,
          percentage: asset.percentage,
        })),
      })),
      cursor: nextCursor,
      limit: parsed.limit,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'SignalCards');
  }
};

const matchesCohort = (
  rule: ExecuteRule,
  session: { playerEntryAt: Date } | null,
): boolean => {
  switch (rule.cohort) {
    case 'ALL':
      return true;
    case 'NO_SESSION':
      return !session;
    case 'BEFORE_CUTOFF': {
      if (!rule.cutoffDate || !session) return false;
      return session.playerEntryAt < new Date(rule.cutoffDate);
    }
    case 'AFTER_CUTOFF': {
      if (!rule.cutoffDate) return false;
      if (!session) return true;
      return session.playerEntryAt >= new Date(rule.cutoffDate);
    }
    default:
      return false;
  }
};

export const checkExecuteGate = async (
  userId: string,
  signal: { executeAllowed: boolean; executeRules: unknown },
) => {
  if (!signal.executeAllowed) {
    return { blocked: true as const, message: 'The Reader has not opened execute today.' };
  }

  const rules = (signal.executeRules ?? []) as ExecuteRule[];
  if (!rules.length) return { blocked: false as const };

  const session = await prisma.userSignalSession.findFirst({
    where: { userId, status: 'OPEN' },
    orderBy: { playerEntryAt: 'desc' },
    select: { playerEntryAt: true },
  });

  for (const rule of rules) {
    if (!matchesCohort(rule, session)) continue;
    switch (rule.action) {
      case 'BLOCK':
        return { blocked: true as const, message: rule.blockMessage ?? 'Execute blocked.' };
      case 'OVERRIDE_ASSETS':
        return { blocked: false as const, overrideAssets: rule.overrideAssets };
      case 'APPLY_DISPLAYED':
        return { blocked: false as const };
    }
  }
  return { blocked: false as const };
};

export const canExecute = async (userId: string) => {
  try {
    const signal = await getCurrentSignal();
    const gate = await checkExecuteGate(userId, signal);
    return {
      canExecute: !gate.blocked,
      message: gate.blocked ? gate.message : undefined,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'CanExecute');
  }
};

export const executeSignal = async (userId: string) => {
  try {
    logger.info('signal.execute.start', { userId });

    const signal = await getCurrentSignal();

    // 1. Execute Gate
    const gate = await checkExecuteGate(userId, signal);
    if (gate.blocked) {
      throw new HttpError(403, gate.message, undefined, 'EXECUTE_BLOCKED');
    }

    // 2. Check if this is a SELL signal (%100 CASH)
    const effectiveAssets = normalizeSignalAssets(
      gate.overrideAssets
        ? gate.overrideAssets.map((a, i) => ({ id: `override-${i}`, symbol: a.symbol, percentage: a.percentage, signalId: signal.id }))
        : signal.assets,
    );
    const isSellSignal = effectiveAssets.length === 0;

    // 3. Cycle management
    const cycle = await ensureSignalCycleFromCurrentSignal(signal);
    let rotatedToNewSignal = false;

    const existingOpenSession = await prisma.userSignalSession.findFirst({
      where: { userId, status: 'OPEN' },
      include: { cycle: { include: { assets: true } } },
      orderBy: { createdAt: 'desc' },
    });

    if (existingOpenSession && existingOpenSession.cycleId !== cycle.id) {
      await closeAllPositions(userId, undefined, OrderSource.SIGNAL);
      await finalizeSession(existingOpenSession);
      rotatedToNewSignal = true;
    }

    // 4. SELL signal — close all signal positions
    if (isSellSignal) {
      await closeAllPositions(userId, undefined, OrderSource.SIGNAL);
      if (existingOpenSession && existingOpenSession.cycleId === cycle.id) {
        await finalizeSession(existingOpenSession);
      }
      await closeCycle(cycle.id);

      await prisma.signal.update({
        where: { id: signal.id },
        data: { executeCount: { increment: 1 } },
      });
      await recordActivity(userId, 'EXECUTE');

      logger.info('signal.execute.sell', { userId });
      return {
        applied: true,
        action: 'SOLD_ALL' as const,
        message: 'Tüm sinyal pozisyonları kapatıldı.',
        results: [],
        meta: { cycleId: cycle.id, addedMarginUsd: '0' },
      };
    }

    // 5. BUY signal — open/scale positions
    const reusableSession =
      existingOpenSession && existingOpenSession.cycleId === cycle.id ? existingOpenSession : null;
    const createdSessionNow = !reusableSession;
    const activeSession = reusableSession
      ? reusableSession
      : await createSession({
          userId,
          cycleId: cycle.id,
          cycleStartedAt: cycle.startedAt,
          signalId: signal.id,
        });

    const computed = await computeTargetForUser(userId, cycle);

    if (computed.targetMargins.size === 0 && computed.openSignalPositions.length === 0) {
      throw new HttpError(400, 'Insufficient funds to apply signal');
    }

    const wasSameSignal = activeSession.lastSeenSignalId === signal.id;
    const missingAnyTarget = Array.from(computed.targetMargins.keys()).some(
      symbol => !computed.openSignalPositions.some(pos => pos.symbol === symbol),
    );

    const { results, addedMarginUsd } = await reconcileSignalPositions({
      userId,
      sessionId: activeSession.id,
      targetMargins: computed.targetMargins,
    });

    // 6. Set signalLocked on opened/scaled positions
    const positionIdsToLock = results
      .filter(r => r.positionId && (r.status === 'OPENED' || r.status === 'SCALED' || r.status === 'LINKED'))
      .map(r => r.positionId!);
    if (positionIdsToLock.length > 0) {
      await prisma.position.updateMany({
        where: { id: { in: positionIdsToLock } },
        data: { signalLocked: true },
      });
    }

    const actionHappened = results.some(result => result.status === 'OPENED' || result.status === 'SCALED');

    const updatedSession = await prisma.userSignalSession.update({
      where: { id: activeSession.id },
      data: {
        lastSeenSignalId: signal.id,
        ...(addedMarginUsd.gt(0)
          ? { contributionUsd: { increment: addedMarginUsd } }
          : {}),
        lastTargetAppliedUsd: new Decimal(computed.targetTotal),
        ...(!createdSessionNow && missingAnyTarget
          ? { deviatedAt: activeSession.deviatedAt ?? new Date() }
          : {}),
      },
    });

    // 7. Streak, XP, counters
    await prisma.signal.update({
      where: { id: signal.id },
      data: { executeCount: { increment: 1 } },
    });
    await recordActivity(userId, 'EXECUTE');

    if (actionHappened) {
      sendRewardEvent({ type: 'SIGNAL_APPLIED', userId }).catch(error => {
        logger.error('signal.execute.reward.event.error', { error });
      });
    }

    // 8. Notification
    sendNotificationEventBulk([{
      userId,
      topic: NotificationTopic.SIGNAL,
      templateKey: 'signal_executed',
      data: { marketTrend: signal.marketTrend ?? 'N/A' },
    }]).catch(err => logger.error('signal.execute.notif.failed', { err }));

    // Socket.IO: signal executed for this user
    publisher.publish('signal:executed', JSON.stringify({
      userId,
      signalId: signal.id,
      results,
      ts: new Date().toISOString(),
    })).catch(err => logger.error('signal.execute.socket.failed', { err }));

    if (!actionHappened) {
      const message = wasSameSignal ? 'Sinyalleri zaten uygulamışsın.' : 'Sinyalleri takip ediyorsun.';
      return {
        applied: false,
        action: wasSameSignal ? 'NOOP_ALREADY_APPLIED' : 'NOOP_FOLLOWING',
        message,
        signalStatus: updatedSession.deviatedAt ? 'DEVIATED' : 'APPLIED',
        results,
        meta: { cycleId: cycle.id, addedMarginUsd: '0' },
      };
    }

    const openedCount = results.filter(r => r.status === 'OPENED').length;
    const scaledCount = results.filter(r => r.status === 'SCALED').length;

    const action = rotatedToNewSignal
      ? 'ROTATED_TO_NEW_SIGNAL'
      : !createdSessionNow && missingAnyTarget
      ? 'REOPENED_AFTER_MANUAL_CLOSE'
      : openedCount > 0 && scaledCount === 0
        ? 'APPLIED_FIRST_TIME'
        : scaledCount > 0 && openedCount === 0
          ? 'SCALED_WITH_NEW_BALANCE'
          : 'APPLIED_FIRST_TIME';

    const message = !createdSessionNow && missingAnyTarget
      ? 'Sinyallerin dışında hareket ediyorsunuz. Bu oyun deneyimi size aittir.'
      : action === 'ROTATED_TO_NEW_SIGNAL'
        ? 'Sinyal değiştiği için pozisyonlar güncellendi.'
      : action === 'SCALED_WITH_NEW_BALANCE'
        ? 'Yeni bakiye mevcut pozisyona eklendi.'
        : 'Sinyaller uygulandı.';

    logger.info('signal.execute.success', { userId, action, results });

    return {
      applied: true,
      action,
      message,
      signalStatus: updatedSession.deviatedAt ? 'DEVIATED' : 'APPLIED',
      results,
      meta: {
        cycleId: cycle.id,
        addedMarginUsd: addedMarginUsd.toFixed(0, Decimal.ROUND_DOWN),
      },
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'SignalExecution');
  }
};

/** @deprecated Use executeSignal instead */
export const applySignal = async (userId: string) => {
  return executeSignal(userId);
};

export const reactToSignal = async (userId: string, signalId: string, emoji: string) => {
  try {
    const signal = await prisma.signal.findUnique({ where: { id: signalId } });
    if (!signal) throw new HttpError(404, 'Signal not found');

    const reaction = await prisma.$transaction(async tx => {
      const upserted = await tx.signalReaction.upsert({
        where: { userId_signalId: { userId, signalId } },
        create: { userId, signalId, emoji },
        update: { emoji },
      });

      const count = await tx.signalReaction.count({ where: { signalId } });
      await tx.signal.update({
        where: { id: signalId },
        data: { reactionCount: count },
      });

      return upserted;
    });

    // If execute is not allowed, reaction preserves streak
    if (!signal.executeAllowed) {
      await recordActivity(userId, 'REACTION');
    }

    return reaction;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'SignalReaction');
  }
};

export const getSignalReactions = async (signalId: string) => {
  const reactions = await prisma.signalReaction.groupBy({
    by: ['emoji'],
    where: { signalId },
    _count: { emoji: true },
  });

  return reactions.map(r => ({
    emoji: r.emoji,
    count: r._count.emoji,
  }));
};

export const getSignalPositions = async (userId: string) => {
  try {
    ensurePermission('signal/READ', { ownerId: userId, allowRoles: ['USER', 'ADMIN'] });

    return prisma.position.findMany({
      where: {
        userId,
        source: OrderSource.SIGNAL,
        status: PositionStatus.OPEN,
      },
      orderBy: { openedAt: 'desc' },
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'SignalPositions');
  }
};

export const getSignalProgress = async (userId: string) => {
  try {
    ensurePermission('signal/READ', { ownerId: userId, allowRoles: ['USER', 'ADMIN'] });
    return getProgress(userId);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'SignalProgress');
  }
};

