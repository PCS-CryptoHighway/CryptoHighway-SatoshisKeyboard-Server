import crypto from 'crypto';
import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import { validate } from '../../utils/validate';
import logger from '../../core/config/logger';
import { ensurePermission } from '../../core/services/permission.service';
import { getCurrentPrice } from '../leverage/binance/binance.service';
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
  Signal,
  SignalAsset,
  NotificationTopic,
} from '@prisma/client';
import { createOrder } from '../leverage/order/order.service';
import { closeAllPositions } from '../leverage/position/position.service';
import { getWalletByUserId, withDrawFunds } from '../wallet/wallet.service';
import { sendRewardEvent } from '../reward/reward.queue';
import { sendNotificationEventBulk } from '../notification/notification.queue';
import { Decimal } from '@prisma/client/runtime/library';
import { decodeCursor, encodeCursor } from '../../utils/keyset-helpers';

const CASH_SYMBOLS = new Set(['USDT', 'USD', 'CASH']);

const toInteger = (num: number) => Math.floor(num);

type NormalizedAsset = {
  symbol: string;
  percentage: number;
};

type ApplyResult = {
  symbol: string;
  status: 'OPENED' | 'SCALED' | 'LINKED' | 'FAILED';
  orderId?: string;
  positionId?: string;
  amountUsd?: string;
  error?: unknown;
};

type SignalCycleWithAssets = Prisma.SignalCycleGetPayload<{
  include: { assets: true };
}>;

type OpenSignalSessionWithCycle = Prisma.UserSignalSessionGetPayload<{
  include: { cycle: { include: { assets: true } } };
}>;

type WalletWithPools = Awaited<ReturnType<typeof getWalletByUserId>>;

const normalizeTradingSymbol = (symbol: string) => {
  const s = symbol.toUpperCase().trim();
  if (s.endsWith('USDT')) return s;
  return `${s}USDT`;
};

const normalizeSignalAssets = (assets: SignalAsset[]): NormalizedAsset[] => {
  return assets
    .filter(asset => asset.percentage > 0)
    .map(asset => ({
      symbol: normalizeTradingSymbol(asset.symbol),
      percentage: asset.percentage,
    }))
    .filter(asset => !CASH_SYMBOLS.has(asset.symbol));
};

const buildSignalHash = (assets: NormalizedAsset[]) => {
  const canonical = [...assets]
    .sort((a, b) => a.symbol.localeCompare(b.symbol))
    .map(a => `${a.symbol}:${a.percentage.toFixed(6)}`)
    .join('|');
  return crypto.createHash('sha256').update(canonical).digest('hex');
};

const buildTargetMargins = (usableBalance: number, assets: NormalizedAsset[]) => {
  const totalPercentage = assets.reduce((acc, curr) => acc + curr.percentage, 0);
  // Normalize UP to 100% — if signal has 60% BTC + 40% CASH (filtered out),
  // BTC should get 100% of usable balance, not 60%.
  const normalizationFactor = totalPercentage > 0 ? 100 / totalPercentage : 0;

  const target = new Map<string, number>();
  for (const asset of assets) {
    const effectivePercentage = asset.percentage * normalizationFactor;
    const rawAllocation = usableBalance * (effectivePercentage / 100);
    const finalMarginUsd = toInteger(rawAllocation);
    if (finalMarginUsd >= 1) {
      target.set(asset.symbol, finalMarginUsd);
    }
  }

  return target;
};

const sumMargins = (positions: Position[]) => {
  return positions.reduce((sum, pos) => sum.plus(pos.marginUsd), new Decimal(0));
};

const getSignalPoolBalance = (wallet: WalletWithPools) => {
  // Use total balance across all pools (pool system is legacy)
  return wallet.poolBalances.reduce((sum, pb) => sum.plus(pb.usdBalance), new Decimal(0));
};

const getPriceSafe = async (symbol: string) => {
  try {
    return await getCurrentPrice(symbol);
  } catch (error) {
    logger.warn('signal.price.snapshot.failed', { symbol, error });
    return new Decimal(0);
  }
};

const fetchPriceMap = async (symbols: string[]) => {
  const unique = Array.from(new Set(symbols));
  const pairs = await Promise.all(
    unique.map(async symbol => {
      const price = await getPriceSafe(symbol);
      return [symbol, price] as const;
    }),
  );
  return new Map<string, Decimal>(pairs);
};

const ensureSignalCycleForSignal = async (signal: Signal & { assets: SignalAsset[] }) => {
  const normalizedAssets = normalizeSignalAssets(signal.assets);
  const signalHash = buildSignalHash(normalizedAssets);

  const openCycle = await prisma.signalCycle.findFirst({
    where: { status: 'OPEN' },
    include: { assets: true },
    orderBy: { startedAt: 'desc' },
  });

  if (openCycle && openCycle.signalHash === signalHash) {
    return openCycle;
  }

  const entryPriceMap = await fetchPriceMap(normalizedAssets.map(a => a.symbol));
  const exitPriceMap = openCycle
    ? await fetchPriceMap(openCycle.assets.map(asset => asset.symbol))
    : new Map<string, Decimal>();

  return prisma.$transaction(async tx => {
    if (openCycle) {
      await tx.signalCycle.update({
        where: { id: openCycle.id },
        data: {
          status: 'CLOSED',
          endedAt: signal.createdAt,
          endSignalId: signal.id,
        },
      });

      for (const asset of openCycle.assets) {
        const officialExitPrice = exitPriceMap.get(asset.symbol) ?? new Decimal(0);
        await tx.signalCycleAsset.update({
          where: { id: asset.id },
          data: { officialExitPrice },
        });
      }
    }

    return tx.signalCycle.create({
      data: {
        signalHash,
        startSignalId: signal.id,
        startedAt: signal.createdAt,
        assets: {
          create: normalizedAssets.map(asset => ({
            symbol: asset.symbol,
            percentage: asset.percentage,
            officialEntryPrice: entryPriceMap.get(asset.symbol) ?? new Decimal(0),
          })),
        },
      },
      include: { assets: true },
    });
  });
};

const ensureSignalCycleFromCurrentSignal = async (signal: Signal & { assets: SignalAsset[] }) => {
  const openCycle = await prisma.signalCycle.findFirst({
    where: { status: 'OPEN' },
    include: { assets: true },
    orderBy: { startedAt: 'desc' },
  });
  if (openCycle) return openCycle;
  return ensureSignalCycleForSignal(signal);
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

const finalizeSession = async (session: OpenSignalSessionWithCycle) => {
  const closedPositions = await prisma.position.findMany({
    where: {
      signalSessionId: session.id,
      status: PositionStatus.CLOSED,
      source: OrderSource.SIGNAL,
    },
  });

  const realizedPnlUsd = closedPositions.reduce((sum, pos) => sum.plus(pos.pnlUsd), new Decimal(0));

  const playerPnlPercent = session.contributionUsd.gt(0)
    ? realizedPnlUsd.div(session.contributionUsd).mul(100)
    : null;

  const officialPnlPercentValue = session.cycle.assets.reduce((sum, asset) => {
    if (!asset.officialExitPrice || asset.officialEntryPrice.lte(0)) return sum;
    const symbolPct = new Decimal(asset.percentage).div(100);
    const pctChange = asset.officialExitPrice.minus(asset.officialEntryPrice).div(asset.officialEntryPrice);
    return sum.plus(symbolPct.mul(pctChange).mul(100));
  }, new Decimal(0));

  return prisma.userSignalSession.update({
    where: { id: session.id },
    data: {
      status: 'CLOSED',
      playerExitAt: new Date(),
      officialExitAt: session.cycle.endedAt ?? new Date(),
      realizedPnlUsd,
      officialPnlPercent: session.cycle.endedAt ? officialPnlPercentValue : null,
      playerPnlPercent,
    },
  });
};

const createSession = async (params: {
  userId: string;
  cycleId: string;
  cycleStartedAt: Date;
  signalId: string;
}) => {
  const now = new Date();
  return prisma.userSignalSession.create({
    data: {
      userId: params.userId,
      cycleId: params.cycleId,
      playerEntryAt: now,
      officialEntryAt: params.cycleStartedAt,
      lastSeenSignalId: params.signalId,
    },
  });
};

const computeTargetForUser = async (userId: string, cycle: SignalCycleWithAssets) => {
  const wallet = await getWalletByUserId(userId);
  const openSignalPositions = await prisma.position.findMany({
    where: {
      userId,
      status: PositionStatus.OPEN,
      source: OrderSource.SIGNAL,
    },
  });

  const openMargin = sumMargins(openSignalPositions);
  const totalCapital = getSignalPoolBalance(wallet).plus(openMargin);
  // Use 100% of capital for signal allocation (no safety margin)
  const usableBalance = toInteger(Number(totalCapital));
  const cycleAssets = cycle.assets.map(asset => ({
    symbol: asset.symbol,
    percentage: asset.percentage,
  }));

  const targetMargins = buildTargetMargins(usableBalance, cycleAssets);
  const targetTotal = Array.from(targetMargins.values()).reduce((sum, val) => sum + val, 0);

  return {
    wallet,
    openSignalPositions,
    targetMargins,
    usableBalance,
    targetTotal,
    currentAppliedTotal: Number(openMargin.toFixed(0, Decimal.ROUND_DOWN)),
  };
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
        topic: NotificationTopic.SYSTEM, 
        templateKey: 'signal_created',
        data: {
          marketTrend: result.marketTrend ?? 'N/A',
        },
      }));
      sendNotificationEventBulk(payloads).catch(err => logger.error('signal.create.notif.failed', { err }));
    }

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

    logger.info('signal.update.success', { signalId: result.id });

    // Broadcast update notification to followers
    const activeSessions = await prisma.userSignalSession.findMany({
      where: { status: 'OPEN' },
      select: { userId: true },
    });

    if (activeSessions.length > 0) {
      const payloads = activeSessions.map(session => ({
        userId: session.userId,
        topic: NotificationTopic.SYSTEM,
        templateKey: 'signal_updated',
        data: {
          marketTrend: result.marketTrend ?? 'N/A',
        },
      }));
      sendNotificationEventBulk(payloads).catch(err => logger.error('signal.update.notif.failed', { err }));
    }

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

    const where: Prisma.SignalWhereInput = {};

    if (parsed.from || parsed.to) {
      where.createdAt = {
        ...(parsed.from ? { gte: new Date(parsed.from) } : {}),
        ...(parsed.to ? { lte: new Date(parsed.to) } : {}),
      };
    }

    if (!parsed.includeCurrent) {
      const current = await prisma.signal.findFirst({
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      });
      if (current) {
        where.id = { not: current.id };
      }
    }

    const cursorPayload = decodeCursor<{ createdAt: string; id: string }>(parsed.cursor);
    if (cursorPayload) {
      const createdAt = new Date(cursorPayload.createdAt);
      where.OR = [
        { createdAt: { lt: createdAt } },
        {
          AND: [{ createdAt }, { id: { lt: cursorPayload.id } }],
        },
      ];
    }

    const take = parsed.limit + 1;
    const rows = await prisma.signal.findMany({
      where,
      include: { assets: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take,
    });

    const hasMore = rows.length > parsed.limit;
    const data = hasMore ? rows.slice(0, parsed.limit) : rows;

    const last = data[data.length - 1];
    const nextCursor = hasMore && last
      ? encodeCursor({
          createdAt: last.createdAt.toISOString(),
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

export const applySignal = async (userId: string) => {
  try {
    logger.info('signal.apply.start', { userId });

    const signal = await getCurrentSignal();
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

    const actionHappened = results.some(result => result.status === 'OPENED' || result.status === 'SCALED');

    const updatedSession = await prisma.userSignalSession.update({
      where: { id: activeSession.id },
      data: {
        lastSeenSignalId: signal.id,
        ...(addedMarginUsd.gt(0)
          ? {
              contributionUsd: { increment: addedMarginUsd },
            }
          : {}),
        lastTargetAppliedUsd: new Decimal(computed.targetTotal),
        ...(!createdSessionNow && missingAnyTarget
          ? { deviatedAt: activeSession.deviatedAt ?? new Date() }
          : {}),
      },
    });

    if (actionHappened) {
      sendRewardEvent({ type: 'SIGNAL_APPLIED', userId }).catch(error => {
        logger.error('signal.apply.reward.event.error', { error });
      });
    }

    if (!actionHappened) {
      const message = wasSameSignal ? 'Sinyalleri zaten uygulamışsın.' : 'Sinyalleri takip ediyorsun.';
      return {
        applied: false,
        action: wasSameSignal ? 'NOOP_ALREADY_APPLIED' : 'NOOP_FOLLOWING',
        message,
        signalStatus: updatedSession.deviatedAt ? 'DEVIATED' : 'APPLIED',
        results,
        meta: {
          cycleId: cycle.id,
          addedMarginUsd: '0',
        },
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

    logger.info('signal.apply.success', { userId, action, results });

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
    throw prismaProblems(error, 'SignalApplication');
  }
};

