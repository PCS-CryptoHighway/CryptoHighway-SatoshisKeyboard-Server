import { LeaderboardJobPayload, leaderboardQueue } from './../../leaderboard/leaderboard.queue';
import { HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import {
  addOrderCommandSchema,
  closePositionCommandSchema,
  createPositionCommandSchema,
} from './position.schema';
import prisma, { TxOnly } from '../../../core/config/db';
import { validate } from '../../../utils/validate';
import { depositFunds, withDrawFunds } from '../../wallet/wallet.service';
import logger from '../../../core/config/logger';
import { publisher } from '../../../core/config/redis';
import { Decimal } from '@prisma/client/runtime/library';
import { ListItemRequest } from '../../../core/types/schema';
import { buildOrderBy } from '../../../utils/order-by';
import { buildWhere } from '../../../utils/filter-parser';
import { listWithCursorKeyset } from '../../../utils/cursor-helper';
import { POSITION_CURSOR_DEFAULTS, POSITION_SORT_CFG } from './position.config';
import {
  NotificationTopic,
  Position,
  PositionCloseReason,
  PositionMode,
  PositionSide,
  PositionStatus,
  OrderSource,
  WalletPool,
} from '@prisma/client';
import { calculatePnL } from '../../../utils/pnl';
import { getCurrentPrice } from '../binance/binance.service';
import { sendNotificationEvent, sendNotificationEventBulk } from '../../notification/notification.queue';
import { consumeUserItemByCode } from '../../user/item/user.item.service';
import { BulkJobOptions } from 'bullmq';
import { getPoolByOrderSource } from '../../wallet/wallet.pool-map';

const feeCurrencyForMode = (_mode: PositionMode) => 'GOLD' as const;
const calculateFee = (leverage: number) => Math.floor(leverage / 100);

const calculateLiquidationPrice = (
  entryPrice: Decimal | string | number,
  leverage: number,
  side: 'LONG' | 'SHORT',
): Decimal => {
  const ep = new Decimal(entryPrice);
  const lev = new Decimal(leverage);
  const one = new Decimal(1);

  if (side === 'LONG') {
    return ep.mul(one.sub(one.div(lev)));
  } else {
    return ep.mul(one.add(one.div(lev)));
  }
};

export const createPosition = async (data: unknown, tx: TxOnly) => {
  try {
    const parsed = validate(createPositionCommandSchema, data);
    const positionPool = getPoolByOrderSource(parsed.source);
    logger.debug('createPosition.start', { data });
    await withDrawFunds(tx, {
      userId: parsed.userId,
      amount: parsed.marginUsd,
      source: 'RESERVED',
      pool: positionPool,
    });

    const liquidationPrice = calculateLiquidationPrice(
      parsed.entryPrice,
      parsed.leverage,
      parsed.side,
    );
    const position = await tx.position.create({
      data: {
        ...parsed,
        liquidationPrice,
      },
    });
    logger.info('position.created.success', { positionId: position.id });
    return position;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Position');
  }
};

export const createPositionWithEvent = async (data: unknown) => {
  try {
    const position = await prisma.$transaction(tx => createPosition(data, tx));
    publisher
      .publish(
        'positions:change',
        JSON.stringify({
          version: 'v1',
          type: 'CREATED',
          payload: position,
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

    const candidates = await prisma.position.findMany({
      where: {
        userId,
        status: PositionStatus.OPEN,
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
        const fee = calculateFee(p.leverage);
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

        await tx.position.update({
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

    const candidates = await prisma.position.findMany({
      where: {
        userId,
        status: PositionStatus.OPEN,
        actioned: false,
      },
    });

    if (!candidates.length) {
      return {
        harvested: 0,
        totalProfitUsd: new Decimal(0),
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

    let totalProfitUsd = new Decimal(0);
    const fee: Record<'GOLD', number> = { GOLD: 0 };
    let count = 0;

    for (const p of candidates) {
      const price = priceMap.get(p.symbol);
      if (!price) continue;
      const pnl = calculatePnL(p, price);
      if (pnl.lte(0)) continue;
      totalProfitUsd = totalProfitUsd.plus(pnl);
      const f = calculateFee(p.leverage);
      fee.GOLD += f;
      count += 1;
    }

    return {
      harvested: count,
      totalProfitUsd,
      fee,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'HarvestProfitsPreview');
  }
};

export const closePosition = async (data: unknown) => {
  try {
    const parsed = validate(closePositionCommandSchema, data);
    const { positionId, closePrice, closeReason, userId } = parsed;
    let currentPrice: Decimal | undefined = closePrice;

    logger.debug('closePosition.start', { data });

    const position = await prisma.$transaction(async tx => {
      const currentPos = await tx.position.findFirst({
        where: { id: positionId, userId, status: PositionStatus.OPEN },
      });
      if (!currentPos) {
        logger.warn('closePosition.warning.position_not_found', { positionId });
        return null;
      }

      // signalLocked guard: only MANUAL close is blocked
      if (currentPos.signalLocked && closeReason === PositionCloseReason.MANUAL) {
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
      if (closeReason === PositionCloseReason.LIQUIDATION) {
        finalPnl = Decimal.max(finalPnl, currentPos.marginUsd.negated());
      }

      const refund = Decimal.max(new Decimal(0), currentPos.marginUsd.plus(finalPnl));
      if (refund.gt(0)) {
        await depositFunds(tx, {
          userId,
          amount: refund,
          source: 'BALANCE',
          pool: getPoolByOrderSource(currentPos.source),
        });
      }
      const updatedCount = await tx.position.updateMany({
        where: { id: positionId, userId, status: PositionStatus.OPEN },
        data: {
          status: PositionStatus.CLOSED,
          closePrice: currentPrice!,
          pnlUsd: finalPnl,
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
      return tx.position.findUnique({ where: { id: positionId } });
    });
    if (position) {
      logger.info('closePosition.success', { positionId: position.id });
      publisher
        .publish(
          'positions:change',
          JSON.stringify({
            version: 'v1',
            type: 'CLOSED',
            payload: position,
            meta: {
              ts: new Date().toISOString(),
              source: 'service',
            },
          }),
        )
        .catch(error => {
          logger.error('CRITICAL: Failed to publish position closed event', { error });
        });
      if (position.mode === PositionMode.MARKET && position.marginUsd.gt(0)) {
        const pnlPercent = position.pnlUsd.div(position.marginUsd).mul(100);

        await leaderboardQueue.add('entry', {
          kind: 'MARKET' as const,
          userId: position.userId,
          positionId: position.id,
          closedAt: position.closedAt!.toISOString(),
          pnlPercent: Number(pnlPercent.toString()),
        });
      }
      if (closeReason === PositionCloseReason.MANUAL) {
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
    }
    return position;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Position');
  }
};

export const addOrder = async (positionId: string, userId: string, data: unknown) => {
  try {
    const parsed = validate(addOrderCommandSchema, data);
    logger.debug('addOrder.start', { data });
    const position = await prisma.$transaction(async tx => {
      const current = await tx.position.findFirst({
        where: { id: positionId, userId, status: PositionStatus.OPEN },
      });
      if (!current) {
        throw new HttpError(404, 'Position not found', undefined, 'POSITION_NOT_FOUND');
      }
      validateTPSL(parsed.takeProfitPrice, parsed.stopLossPrice, current.entryPrice, current.side);
      const updated = await tx.position.updateManyAndReturn({
        where: { id: positionId, userId, status: PositionStatus.OPEN },
        data: {
          ...parsed,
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
        'positions:change',
        JSON.stringify({
          version: 'v1',
          type: 'UPDATED',
          payload: position,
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
      stopLossPrice: position.stopLossPrice,
      takeProfitPrice: position.takeProfitPrice,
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
      ...((baseWhere as any)?.source ? {} : { source: { not: OrderSource.SIGNAL } }),
      // Default to OPEN positions unless the caller explicitly filters by status.
      ...((baseWhere as any)?.status ? {} : { status: PositionStatus.OPEN }),
    };
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const [positions, totalCount] = await Promise.all([
      listWithCursorKeyset({
        prismaFindMany: prisma.position.findMany,
        sortCfg: POSITION_SORT_CFG,
        cursorDefaults: POSITION_CURSOR_DEFAULTS,
        where,
        orderByRaw,
        cursor: cursor ? String(cursor) : undefined,
        limit: take,
      }),
      prisma.position.count({ where }),
    ]);

    logger.info('getPositions.success', {
      count: positions.data.length,
      nextCursor: positions.cursor,
      totalCount,
    });
    const positionsWithPnl = await getPositionsWithPnl(positions.data);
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

export async function getPositionsWithPnl(positions: Position[]): Promise<Position[]> {
  if (!positions.length) return positions;

  const openPositions = positions.filter(p => p.status === PositionStatus.OPEN);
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
    if (p.status !== PositionStatus.OPEN) return p;

    const currentPrice = priceMap.get(p.symbol);
    if (!currentPrice) return p;

    const pnl = calculatePnL(p, currentPrice).toDP(2);
    return { ...p, pnlUsd: pnl } as Position;
  });
}

const validateTPSL = (
  tp: Decimal | undefined,
  sl: Decimal | undefined,
  price: Decimal,
  side: PositionSide,
) => {
  if (side === 'LONG') {
    if (tp && tp.lte(price)) {
      throw new HttpError(400, 'TP must be above current price', undefined, 'TP_BELOW_FOR_LONG');
    }
    if (sl && sl.gte(price)) {
      throw new HttpError(400, 'SL must be below current price', undefined, 'SL_ABOVE_FOR_LONG');
    }
  } else if (side === 'SHORT') {
    if (tp && tp.gte(price)) {
      throw new HttpError(400, 'TP must be below current price', undefined, 'TP_ABOVE_FOR_SHORT');
    }
    if (sl && sl.lte(price)) {
      throw new HttpError(400, 'SL must be above current price', undefined, 'SL_BELOW_FOR_SHORT');
    }
  }
  return true;
};

export const closeAllPositions = async (
  userId: string,
  side?: PositionSide,
  source?: OrderSource,
) => {
  try {
    // When source is SIGNAL, close all signal positions (called by signal service).
    // Otherwise, skip signalLocked positions to prevent manual bulk close of signal positions.
    const positions = await prisma.position.findMany({
      where: {
        userId,
        status: PositionStatus.OPEN,
        ...(side && { side }),
        ...(source && { source }),
        ...(source !== OrderSource.SIGNAL && { signalLocked: false }),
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

const processBulkClose = async (userId: string, positions: Position[], reasonCode: string, source?: OrderSource) => {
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
      const refund = Decimal.max(new Decimal(0), p.marginUsd.plus(finalPnl));

      return {
        original: p,
        updates: {
          status: PositionStatus.CLOSED,
          closePrice: currentPrice,
          pnlUsd: finalPnl,
          closedAt: new Date(),
          closeReason: source === OrderSource.SIGNAL
            ? PositionCloseReason.SIGNAL_CLOSE
            : PositionCloseReason.MANUAL,
        },
        refundAmount: refund,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  if (calculatedPositions.length === 0) return [];

  await prisma.$transaction(async tx => {
    const refundByPool = new Map<WalletPool, Decimal>();
    for (const item of calculatedPositions) {
      if (item.refundAmount.lte(0)) continue;
      const pool = getPoolByOrderSource(item.original.source);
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
      await tx.position.update({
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
      payload: finalPosition,
      meta: {
        ts: nowIso,
        source: 'service',
        bulkReason: reasonCode,
      },
    });
    redisPromises.push(publisher.publish('positions:change', redisPayload));

    if (finalPosition.mode === PositionMode.MARKET && finalPosition.marginUsd.gt(0)) {
      const pnlPercent = finalPosition.pnlUsd.div(finalPosition.marginUsd).mul(100);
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

  return calculatedPositions.map(c => ({ ...c.original, ...c.updates }));
};
