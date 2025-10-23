import { HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import {
  addOrderCommandSchema,
  closePositionCommandSchema,
  createPositionCommandSchema,
} from './position.schema';
import prisma from '../../../core/config/db';
import { validate } from '../../../utils/validate';
import { binanceSpot } from '../binance/binance.service';
import { depositFunds, reserveFunds, withDrawFunds } from '../../wallet/wallet.service';
import logger from '../../../core/config/logger';
import { publisher } from '../../../core/config/redis';
import { Decimal } from '@prisma/client/runtime/library';
import { ListItemRequest } from '../../../core/types/schema';
import { buildOrderBy } from '../../../utils/order-by';
import { buildWhere } from '../../../utils/filter-parser';
import { listWithCursorKeyset } from '../../../utils/cursor-helper';
import { POSITION_CURSOR_DEFAULTS, POSITION_SORT_CFG } from './position.config';
import { PositionCloseReason, PositionStatus } from '@prisma/client';
import { calculatePnL } from '../../../utils/pnl';

const POSITION_CHANGE_CHANNEL = 'positions:change';

const getCurrentPrice = async (symbol: string) => {
  const midPrice = await binanceSpot.getMidPrice(symbol);
  return new Decimal(midPrice);
};

const getFee = (leverage: number) => {
  return Math.floor(leverage / 100);
};

export const createPosition = async (data: unknown) => {
  try {
    const parsed = validate(createPositionCommandSchema, data);
    logger.debug('createPosition.start', { data });
    const entryPrice = await getCurrentPrice(parsed.symbol);
    const position = await prisma.$transaction(async tx => {
      await reserveFunds(tx, {
        userId: parsed.userId,
        currency: 'USD',
        amount: parsed.marginUsd,
      });
      const fee = getFee(parsed.leverage);
      if (fee > 0) {
        await withDrawFunds(tx, {
          userId: parsed.userId,
          currency: 'PCS',
          amount: new Decimal(fee),
          source: 'BALANCE',
        });
      }
      const created = await tx.position.create({
        data: {
          userId: parsed.userId,
          symbol: parsed.symbol,
          side: parsed.side,
          leverage: parsed.leverage,
          entryPrice: entryPrice,
          sizeUsd: parsed.sizeUsd,
          marginUsd: parsed.marginUsd,
          stopLossPrice: parsed.stopLossPrice,
          takeProfitPrice: parsed.takeProfitPrice,
        },
      });
      return created;
    });
    try {
      await publisher.publish(POSITION_CHANGE_CHANNEL, JSON.stringify(position));
      logger.info(`position.created.event`, { position });
    } catch (redisError) {
      logger.error('position.created.event.error', { position, error: redisError });
    }
    logger.info('position.created.success', { position });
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
      const currentPos = await tx.position.findUnique({
        where: { id: parsed.positionId, status: PositionStatus.OPEN, userId },
      });
      if (!currentPos) {
        logger.warn(`closePosition.warning.position_not_found ${positionId}`);
        return null;
      }
      if (!currentPrice) {
        logger.debug('closePosition.warning.current_price_not_provided', { positionId });
        currentPrice = await getCurrentPrice(currentPos.symbol);
        logger.debug('closePosition.info.current_price_fetched', { positionId, currentPrice });
      }
      let finalPnl = calculatePnL(currentPos, currentPrice);
      if (closeReason === PositionCloseReason.LIQUIDATION) {
        finalPnl = Decimal.max(finalPnl, currentPos.marginUsd.negated());
      }
      const amountToReturn = currentPos.marginUsd.plus(finalPnl);
      await withDrawFunds(tx, {
        userId,
        currency: 'USD',
        amount: currentPos.marginUsd,
        source: 'RESERVED',
      });
      if (amountToReturn.gt(0)) {
        await depositFunds(tx, {
          userId,
          currency: 'USD',
          amount: amountToReturn,
          source: 'BALANCE',
        });
      }
      const updated = await tx.position.update({
        where: { id: parsed.positionId, userId },
        data: {
          status: PositionStatus.CLOSED,
          closePrice: currentPrice,
          pnlUsd: finalPnl,
          closedAt: new Date(),
          closeReason: closeReason,
        },
      });
      return updated;
    });
    if (position) {
      logger.info('closePosition.success', { position });
      try {
        await publisher.publish(POSITION_CHANGE_CHANNEL, JSON.stringify(position));
        logger.info(`closePosition.event`, { position });
      } catch (redisError) {
        logger.error('closePosition.event.error', { position, error: redisError });
      }
    }
    return position;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Position');
  }
};

export const addOrder = async (data: unknown) => {
  try {
    const parsed = validate(addOrderCommandSchema, data);
    logger.debug('addOrder.start', { data });
    const position = await prisma.position.findUnique({ where: { id: parsed.positionId } });
    if (!position) {
      throw new HttpError(404, 'Position not found');
    }
    const updated = await prisma.position.update({
      where: { id: parsed.positionId, userId: parsed.userId },
      data: {
        stopLossPrice: parsed.stopLossPrice,
        takeProfitPrice: parsed.takeProfitPrice,
      },
    });
    try {
      await publisher.publish(POSITION_CHANGE_CHANNEL, JSON.stringify(updated));
      logger.info(`position.updated.event`, { updated });
    } catch (redisError) {
      logger.error('position.updated.event.error', { updated, error: redisError });
    }
    logger.info('position.updated.success', { updated });
    return updated;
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
    logger.info('getPositions.success', { positions });
    return positions;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Position');
  }
};
