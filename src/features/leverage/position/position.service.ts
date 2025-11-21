import { leaderboardQueue } from './../../leaderboard/leaderboard.queue';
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
  Position,
  PositionCloseReason,
  PositionMode,
  PositionSide,
  PositionStatus,
} from '@prisma/client';
import { calculatePnL } from '../../../utils/pnl';
import { getCurrentPrice } from '../binance/binance.service';

export const createPosition = async (data: unknown, tx: TxOnly) => {
  try {
    const parsed = validate(createPositionCommandSchema, data);
    logger.debug('createPosition.start', { data });
    if (parsed.fee > 0) {
      await withDrawFunds(tx, {
        userId: parsed.userId,
        currency: 'PCS',
        amount: parsed.fee,
        source: 'RESERVED',
      });
    }
    await withDrawFunds(tx, {
      userId: parsed.userId,
      currency: 'USD',
      amount: parsed.marginUsd,
      source: 'RESERVED',
    });
    const position = await tx.position.create({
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
          currency: 'USD',
          amount: refund,
          source: 'BALANCE',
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
        // pnlPercent = (pnlUsd / marginUsd) * 100
        const pnlPercent = position.pnlUsd.div(position.marginUsd).mul(100);

        await leaderboardQueue.add('entry', {
          kind: 'MARKET' as const,
          userId: position.userId,
          positionId: position.id,
          closedAt: position.closedAt!.toISOString(),
          pnlPercent: Number(pnlPercent.toString()), // handler Decimal'e çeviriyor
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
    };
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const positions = await listWithCursorKeyset({
      prismaFindMany: prisma.position.findMany,
      sortCfg: POSITION_SORT_CFG,
      cursorDefaults: POSITION_CURSOR_DEFAULTS,
      where,
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
    });
    logger.info('getPositions.success', {
      count: positions.data.length,
      nextCursor: positions.cursor,
    });
    const positionsWithPnl = await getPositionsWithPnl(positions.data);
    return {
      data: positionsWithPnl,
      cursor: positions.cursor,
      limit: positions.limit,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Position');
  }
};

async function getPositionsWithPnl(positions: Position[]): Promise<Position[]> {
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
        priceMap.set(symbol, null as any);
      }
    }),
  );

  return positions.map(p => {
    if (p.status !== PositionStatus.OPEN) return p;

    const currentPrice = priceMap.get(p.symbol);
    if (!currentPrice) return p;

    const pnl = calculatePnL(p, currentPrice).toDP(2); // Decimal, 2 hane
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
