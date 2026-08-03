import { LeaderboardJobPayload, leaderboardQueue } from './../../leaderboard/leaderboard.queue';
import { HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import {
  closePositionCommandSchema,
  createPositionCommandSchema,
} from './activeMission.schema';
import prisma, { TxOnly } from '../../../core/config/db';
import { validate } from '../../../utils/validate';
import { depositFunds, withDrawFunds } from '../../memoryCore/memoryCore.service';
import logger from '../../../core/config/logger';
import { publisher } from '../../../core/config/redis';
import { Decimal } from '@prisma/client/runtime/library';
import { ListItemRequest } from '../../../core/types/schema';
import { buildOrderBy } from '../../../utils/deployment-by';
import { buildWhere } from '../../../utils/filter-parser';
import { listWithCursorKeyset } from '../../../utils/cursor-helper';
import { POSITION_CURSOR_DEFAULTS, POSITION_SORT_CFG } from './activeMission.config';
import {
  NotificationTopic,
  ActiveMission,
  ActiveMissionCloseReason,
  MissionMode,
  DeploymentSide,
  ActiveMissionStatus,
  DeploymentSource,
  MemoryCorePool,
} from '@prisma/client';
import { calculatePnL } from '../../../utils/p1xelScore';
import { getCurrentPrice } from '../data-provider/grid-feed.service';
import { sendNotificationEvent, sendNotificationEventBulk } from '../../notification/notification.queue';
import { consumeUserItemByCode } from '../../user/item/user.item.service';
import { BulkJobOptions } from 'bullmq';
import { getPoolByDeploymentSource } from '../../memoryCore/memoryCore.pool-map';
import { remapSideForClient } from '../sanitize-side';
import { isMovementCloseReason, tickTme } from '../../tme/tme.service';

const feeCurrencyForMode = (_mode: MissionMode) => 'GOLD' as const;
const calculateFee = (powerMultiplier: number) => 0;

export const createPosition = async (data: unknown, tx: TxOnly) => {
  try {
    const parsed = validate(createPositionCommandSchema, data);
    const positionPool = getPoolByDeploymentSource(parsed.source);
    logger.debug('createPosition.start', { data });
    await withDrawFunds(tx, {
      userId: parsed.userId,
      amount: parsed.baseEnergy,
      source: 'RESERVED',
      pool: positionPool,
    });

    const position = await tx.activeMission.create({
      data: {
        ...parsed,
      },
    });
    logger.info('position.created.success', { positionId: position.id });
    return position;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Position');
  }
};

export const createActiveMissionWithEvent = async (data: unknown) => {
  try {
    const position = await prisma.$transaction(tx => createPosition(data, tx));
    publisher
      .publish(
        'activeMissions:change',
        JSON.stringify({
          version: 'v1',
          type: 'CREATED',
          payload: remapSideForClient(position),
          meta: {
            ts: new Date().toISOString(),
            source: 'service',
          },
        }),
      )
      .catch(error => {
        logger.error('CRITICAL: Failed to publish position created event', { error });
      });
    return position;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Position');
  }
};

export const harvestOpenProfits = async (userId: string) => {
  try {
    logger.debug('harvestOpenProfits.start', { userId });

    const candidates = await prisma.activeMission.findMany({
      where: {
        userId,
        status: ActiveMissionStatus.OPEN,
        actioned: false,
      },
    });

    if (!candidates.length) return { harvested: 0, totalUsd: new Decimal(0) };

    const symbols = Array.from(new Set(candidates.map(p => p.symbol)));
    const priceMap = new Map<string, Decimal>();

    await Promise.all(
      symbols.map(async symbol => {
        try {
          const price = await getCurrentPrice(symbol);
          priceMap.set(symbol, price);
        } catch (error) {
          logger.error('harvestOpenProfits.price_fetch_failed', { symbol, error });
        }
      }),
    );

    const profitable = candidates
      .map(p => {
        const price = priceMap.get(p.symbol);
        if (!price) return null;
        const pnl = calculatePnL(p, price);
        if (pnl.lte(0)) return null;
        const fee = calculateFee(p.powerMultiplier);
        const feeCurrency = feeCurrencyForMode(p.mode);
        return { position: p, pnl, fee, feeCurrency };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (!profitable.length) return { harvested: 0, totalUsd: new Decimal(0) };

    const totalUsd = profitable.reduce((acc, curr) => acc.plus(curr.pnl), new Decimal(0));

    await prisma.$transaction(async tx => {
      for (const item of profitable) {
        const { position: p, pnl, fee, feeCurrency } = item;

        if (fee > 0) {
          await consumeUserItemByCode(tx, userId, feeCurrency, fee);
        }

        await depositFunds(tx, {
          userId,
          amount: pnl,
          source: 'BALANCE',
        });

        await tx.activeMission.update({
          where: { id: p.id },
          data: { actioned: true },
        });
      }
    });

    logger.info('harvestOpenProfits.success', {
      userId,
      harvested: profitable.length,
      totalUsd: totalUsd.toString(),
    });

    return { harvested: profitable.length, totalUsd: totalUsd.toFixed(0, Decimal.ROUND_DOWN) };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'HarvestProfits');
  }
};

/**
 * Preview harvest: returns per-currency fee totals and profit sum without mutating state.
 */
export const previewHarvestOpenProfits = async (userId: string) => {
  try {
    logger.debug('harvestOpenProfits.preview.start', { userId });

    const candidates = await prisma.activeMission.findMany({
      where: {
        userId,
        status: ActiveMissionStatus.OPEN,
        actioned: false,
      },
    });

    if (!candidates.length) {
      return {
        harvested: 0,
        totalCraftedP1x: new Decimal(0),
        fee: { GOLD: 0 },
      };
    }

    const symbols = Array.from(new Set(candidates.map(p => p.symbol)));
    const priceMap = new Map<string, Decimal>();

    await Promise.all(
      symbols.map(async symbol => {
        try {
          const price = await getCurrentPrice(symbol);
          priceMap.set(symbol, price);
        } catch (error) {
          logger.error('harvestOpenProfits.preview.price_fetch_failed', { symbol, error });
        }
      }),
    );

    let totalCraftedP1x = new Decimal(0);
    const fee: Record<'GOLD', number> = { GOLD: 0 };
    let count = 0;

    for (const p of candidates) {
      const price = priceMap.get(p.symbol);
      if (!price) continue;
      const pnl = calculatePnL(p, price);
      if (pnl.lte(0)) continue;
      totalCraftedP1x = totalCraftedP1x.plus(pnl);
      const f = calculateFee(p.powerMultiplier);
      fee.GOLD += f;
      count += 1;
    }

    return {
      harvested: count,
      totalCraftedP1x,
      fee,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'HarvestProfitsPreview');
  }
};

export const closeActiveMission = async (data: unknown) => {
  try {
    const parsed = validate(closePositionCommandSchema, data);
    const { positionId, closePrice, closeReason, userId } = parsed;
    let currentPrice: Decimal | undefined = closePrice;

    logger.debug('closePosition.start', { data });

    const position = await prisma.$transaction(async tx => {
      const currentPos = await tx.activeMission.findFirst({
        where: { id: positionId, userId, status: ActiveMissionStatus.OPEN },
      });
      if (!currentPos) {
        logger.warn('closePosition.warning.position_not_found', { positionId });
        return null;
      }

      // missionLocked guard: only MANUAL close is blocked
      if (currentPos.missionLocked && closeReason === ActiveMissionCloseReason.MANUAL) {
        throw new HttpError(
          403,
          'Signal positions cannot be closed manually.',
          undefined,
          'SIGNAL_POSITION_LOCKED',
        );
      }

      if (!currentPrice) {
        currentPrice = await getCurrentPrice(currentPos.symbol);
        logger.debug('closePosition.info.current_price_fetched', { positionId, currentPrice });
      }

      let finalPnl = calculatePnL(currentPos, currentPrice!);
      if (closeReason === ActiveMissionCloseReason.LIQUIDATION) {
        finalPnl = Decimal.max(finalPnl, currentPos.baseEnergy.negated());
      }

      const refund = Decimal.max(new Decimal(0), currentPos.baseEnergy.plus(finalPnl));
      if (refund.gt(0)) {
        await depositFunds(tx, {
          userId,
          amount: refund,
          source: 'BALANCE',
          pool: getPoolByDeploymentSource(currentPos.source),
        });
      }
      const updatedCount = await tx.activeMission.updateMany({
        where: { id: positionId, userId, status: ActiveMissionStatus.OPEN },
        data: {
          status: ActiveMissionStatus.CLOSED,
          closePrice: currentPrice!,
          craftedP1x: finalPnl,
          closedAt: new Date(),
          closeReason,
        },
      });
      if (updatedCount.count === 0) {
        throw new HttpError(
          409,
          'Position state changed; cannot close',
          undefined,
          'POSITION_STATE_CHANGED',
        );
      }
      return tx.activeMission.findUnique({ where: { id: positionId } });
    });
    if (position) {
      logger.info('closePosition.success', { positionId: position.id });
      publisher
        .publish(
          'activeMissions:change',
          JSON.stringify({
            version: 'v1',
            type: 'CLOSED',
            payload: remapSideForClient(position),
            meta: {
              ts: new Date().toISOString(),
              source: 'service',
            },
          }),
        )
        .catch(error => {
          logger.error('CRITICAL: Failed to publish position closed event', { error });
        });
      if (position.mode === MissionMode.MARKET && position.baseEnergy.gt(0)) {
        const pnlPercent = position.craftedP1x.div(position.baseEnergy).mul(100);

        await leaderboardQueue.add('entry', {
          kind: 'MARKET' as const,
          userId: position.userId,
          positionId: position.id,
          closedAt: position.closedAt!.toISOString(),
          pnlPercent: Number(pnlPercent.toString()),
        });
      }
      if (closeReason === ActiveMissionCloseReason.MANUAL) {
        void sendNotificationEvent({
          userId: position.userId,
          topic: NotificationTopic.TRADE,
          templateKey: 'trade_position_closed',
          data: {
            symbol: position.symbol,
            price: currentPrice!.toFixed(2),
          },
        });
      }

      // TRUE MIND (TME) — MOVEMENT: pozisyon kapanışı. POST-COMMIT (transaction
      // KAPANDIKTAN sonra; tick asla bir transaction'ın içinden çağrılmaz).
      // Guard `source` üzerinden DEĞİL, ÜRETİLEN `closeReason` üzerinden:
      // yalnız MANUAL. LIQUIDATION / SIGNAL_CLOSE / TAKE_PROFIT / STOP_LOSS
      // dışarıdadır — rep yalnız oyuncunun o an verdiği karardan doğar.
      // Fire-and-forget; flag kapalıyken no-op, hata asla pozisyon yoluna taşmaz.
      if (isMovementCloseReason(position.closeReason)) {
        void tickTme(position.userId, 'POSITION_CLOSE');
      }
    }
    return position;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Position');
  }
};

export const addOrder = async (positionId: string, userId: string, data: unknown) => {
  try {
    logger.debug('addOrder.start', { data });
    const position = await prisma.$transaction(async tx => {
      const current = await tx.activeMission.findFirst({
        where: { id: positionId, userId, status: ActiveMissionStatus.OPEN },
      });
      if (!current) {
        throw new HttpError(404, 'Position not found', undefined, 'POSITION_NOT_FOUND');
      }
      const updated = await tx.activeMission.updateManyAndReturn({
        where: { id: positionId, userId, status: ActiveMissionStatus.OPEN },
        data: {
          ...data as Record<string, unknown>,
        },
      });
      if (updated.length === 0) {
        throw new HttpError(
          409,
          'Position state changed; cannot add order',
          undefined,
          'POSITION_STATE_CHANGED',
        );
      }
      return updated[0];
    });
    publisher
      .publish(
        'activeMissions:change',
        JSON.stringify({
          version: 'v1',
          type: 'UPDATED',
          payload: remapSideForClient(position),
          meta: {
            ts: new Date().toISOString(),
            source: 'service',
          },
        }),
      )
      .catch(error => {
        logger.error('CRITICAL: Failed to publish position updated event', { error });
      });
    logger.info('addOrder.success', { positionId: position.id });
    return {
      positionId: position.id,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Position');
  }
};

export const getPositions = async (req: ListItemRequest, userId: string) => {
  try {
    const { search, query, cursor, limit, sort } = req.query;
    logger.debug('getPositions.start', { search, query, cursor, limit, sort, userId });
    const baseWhere = buildWhere({
      search,
      query,
      searchFields: ['symbol'],
    });
    const orderByRaw = buildOrderBy(sort, POSITION_SORT_CFG, POSITION_CURSOR_DEFAULTS);
    const where = {
      ...baseWhere,
      userId,
      // Hide signal positions from CryptoMarket view — but respect explicit source filter
      ...((baseWhere as any)?.source ? {} : { source: { not: DeploymentSource.MISSION } }),
      // Default to OPEN positions unless the caller explicitly filters by status.
      ...((baseWhere as any)?.status ? {} : { status: ActiveMissionStatus.OPEN }),
    };
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const [positions, totalCount] = await Promise.all([
      listWithCursorKeyset({
        prismaFindMany: prisma.activeMission.findMany,
        sortCfg: POSITION_SORT_CFG,
        cursorDefaults: POSITION_CURSOR_DEFAULTS,
        where,
        orderByRaw,
        cursor: cursor ? String(cursor) : undefined,
        limit: take,
      }),
      prisma.activeMission.count({ where }),
    ]);

    logger.info('getPositions.success', {
      count: positions.data.length,
      nextCursor: positions.cursor,
      totalCount,
    });
    const positionsWithPnl = await getActiveMissionsWithPnl(positions.data);
    return {
      data: positionsWithPnl,
      cursor: positions.cursor,
      limit: positions.limit,
      count: totalCount,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Position');
  }
};

export async function getActiveMissionsWithPnl(positions: ActiveMission[]): Promise<ActiveMission[]> {
  if (!positions.length) return positions;

  const openPositions = positions.filter(p => p.status === ActiveMissionStatus.OPEN);
  const symbols = Array.from(new Set(openPositions.map(p => p.symbol)));
  const priceMap = new Map<string, Decimal>();

  await Promise.all(
    symbols.map(async symbol => {
      try {
        const price = await getCurrentPrice(symbol);
        priceMap.set(symbol, price);
      } catch {
        priceMap.set(symbol, new Decimal(0));
      }
    }),
  );

  return positions.map(p => {
    if (p.status !== ActiveMissionStatus.OPEN) return p;

    const currentPrice = priceMap.get(p.symbol);
    if (!currentPrice) return p;

    const pnl = calculatePnL(p, currentPrice).toDP(2);
    return { ...p, craftedP1x: pnl } as ActiveMission;
  });
}

export const closeAllActiveMissions = async (
  userId: string,
  side?: DeploymentSide,
  source?: DeploymentSource,
) => {
  try {
    // When source is SIGNAL, close all signal positions (called by signal service).
    // Otherwise, skip missionLocked positions to prevent manual bulk close of signal positions.
    const positions = await prisma.activeMission.findMany({
      where: {
        userId,
        status: ActiveMissionStatus.OPEN,
        ...(side && { side }),
        ...(source && { source }),
        ...(source !== DeploymentSource.MISSION && { missionLocked: false }),
      },
    });

    if (!positions.length) return [];

    const reason = side ? `CLOSE_ALL_${side}` : 'CLOSE_ALL';

    return await processBulkClose(userId, positions, reason, source);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Position');
  }
};

const processBulkClose = async (userId: string, positions: ActiveMission[], reasonCode: string, source?: DeploymentSource) => {
  const symbols = Array.from(new Set(positions.map(p => p.symbol)));
  const priceMap = new Map<string, Decimal>();

  await Promise.all(
    symbols.map(async symbol => {
      try {
        const price = await getCurrentPrice(symbol);
        priceMap.set(symbol, price);
      } catch (error) {
        logger.error(`Bulk close price fetch failed for ${symbol}`, { error });
      }
    }),
  );

  const calculatedPositions = positions
    .map(p => {
      const currentPrice = priceMap.get(p.symbol);
      if (!currentPrice) return null;

      const finalPnl = calculatePnL(p, currentPrice);
      const refund = Decimal.max(new Decimal(0), p.baseEnergy.plus(finalPnl));

      return {
        original: p,
        updates: {
          status: ActiveMissionStatus.CLOSED,
          closePrice: currentPrice,
          craftedP1x: finalPnl,
          closedAt: new Date(),
          closeReason: source === DeploymentSource.MISSION
            ? ActiveMissionCloseReason.SIGNAL_CLOSE
            : ActiveMissionCloseReason.MANUAL,
        },
        refundAmount: refund,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  if (calculatedPositions.length === 0) return [];

  await prisma.$transaction(async tx => {
    const refundByPool = new Map<MemoryCorePool, Decimal>();
    for (const item of calculatedPositions) {
      if (item.refundAmount.lte(0)) continue;
      const pool = getPoolByDeploymentSource(item.original.source);
      const current = refundByPool.get(pool) ?? new Decimal(0);
      refundByPool.set(pool, current.plus(item.refundAmount));
    }

    for (const [pool, amount] of refundByPool.entries()) {
      await depositFunds(tx, {
        userId,
        amount,
        source: 'BALANCE',
        pool,
      });
    }

    for (const item of calculatedPositions) {
      await tx.activeMission.update({
        where: { id: item.original.id },
        data: item.updates,
      });
    }
  });

  const redisPromises: Promise<number>[] = [];
  const leaderboardJobs: { name: string; data: LeaderboardJobPayload; opts?: BulkJobOptions }[] =
    [];
  const nowIso = new Date().toISOString();

  calculatedPositions.forEach(item => {
    const finalPosition = { ...item.original, ...item.updates };

    const redisPayload = JSON.stringify({
      version: 'v1',
      type: 'CLOSED',
      payload: remapSideForClient(finalPosition),
      meta: {
        ts: nowIso,
        source: 'service',
        bulkReason: reasonCode,
      },
    });
    redisPromises.push(publisher.publish('activeMissions:change', redisPayload));

    if (finalPosition.mode === MissionMode.MARKET && finalPosition.baseEnergy.gt(0)) {
      const pnlPercent = finalPosition.craftedP1x.div(finalPosition.baseEnergy).mul(100);
      leaderboardJobs.push({
        name: 'entry',
        data: {
          kind: 'MARKET',
          userId: finalPosition.userId,
          positionId: finalPosition.id,
          closedAt: nowIso,
          pnlPercent: Number(pnlPercent.toFixed(2)),
        },
      });
    }
  });

  Promise.all(redisPromises).catch(err => logger.error('Bulk close redis publish error', { err }));

  const notificationPayloads = calculatedPositions.map(item => ({
    userId: item.original.userId,
    topic: NotificationTopic.TRADE,
    templateKey: 'trade_position_closed',
    data: {
      symbol: item.original.symbol,
      price: item.updates.closePrice.toFixed(2),
    },
  }));
  void sendNotificationEventBulk(notificationPayloads);

  if (leaderboardJobs.length > 0) {
    leaderboardQueue
      .addBulk(leaderboardJobs)
      .catch(err => logger.error('Bulk leaderboard add error', { err }));
  }

  logger.info('bulkClose.success', {
    userId,
    count: calculatedPositions.length,
    reason: reasonCode,
  });

  // TRUE MIND (TME) — toplu kapanış TEK oyuncu kararıdır: N pozisyon kapanırsa
  // HACİM N, CREST adımı 1 (belge §2.4). Transaction SONRASI, TEK agrege çağrı
  // (pozisyon başına tick YOK — aksi hâlde tek tıkla N karar yazılırdı).
  // Yalnız MANUAL kapanışlar sayılır: source === MISSION ise üretilen
  // closeReason SIGNAL_CLOSE'dur ve hiç tick yoktur.
  const movementCount = calculatedPositions.filter(item =>
    isMovementCloseReason(item.updates.closeReason),
  ).length;
  if (movementCount > 0) {
    void tickTme(userId, 'POSITION_CLOSE', { volume: movementCount, crestSteps: 1 });
  }

  return calculatedPositions.map(c => ({ ...c.original, ...c.updates }));
};
