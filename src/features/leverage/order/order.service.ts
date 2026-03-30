import prisma from '../../../core/config/db';
import logger from '../../../core/config/logger';
import { validate } from '../../../utils/validate';
import { createOrderCommandSchema, editOrderCommandSchema } from './order.schema';
import { getCurrentPrice } from '../binance/binance.service';
import { prismaProblems } from '../../../utils/problems';
import { HttpError } from '../../../core/types/error';
import { publisher } from '../../../core/config/redis';
import { createPosition } from '../position/position.service';
import { releaseFunds, reserveFunds } from '../../wallet/wallet.service';
import { buildWhere } from '../../../utils/filter-parser';
import { buildOrderBy } from '../../../utils/order-by';
import { listWithCursorKeyset } from '../../../utils/cursor-helper';
import { ListItemRequest } from '../../../core/types/schema';
import { ORDER_CURSOR_DEFAULTS, ORDER_SORT_CFG } from './order.config';
import { NotificationTopic, OrderSource, OrderStatus, PositionMode, PositionSide } from '@prisma/client';
import { sendNotificationEvent } from '../../notification/notification.queue';
import { Decimal } from '@prisma/client/runtime/library';
import { addUserItemByCode, consumeUserItemByCode } from '../../user/item/user.item.service';
import { getPoolByOrderSource } from '../../wallet/wallet.pool-map';

// const getFee = (leverage: number) => {
//   return Math.floor(leverage / 100);
// };

const calculateFee = (leverage: number) => Math.floor(leverage / 100);
const feeCurrencyForMode = (_mode: PositionMode) => 'GOLD' as const;

const calculateLiquidationPrice = (
  price: Decimal,
  leverage: number,
  side: PositionSide,
): Decimal => {
  const lev = new Decimal(leverage);
  const one = new Decimal(1);
  if (side === 'LONG') {
    return price.mul(one.sub(one.div(lev)));
  } else {
    return price.mul(one.add(one.div(lev)));
  }
};

export const createOrder = async (data: unknown) => {
  try {
    const cmd = validate(createOrderCommandSchema, data);
    const orderPool = getPoolByOrderSource(cmd.source ?? OrderSource.MARKETPLACE);
    logger.debug('createOrder.start', { data });

    // ── Strategy Mode Enforcement ──
    const isManualOrder = (cmd.source ?? OrderSource.MARKETPLACE) !== OrderSource.SIGNAL;
    if (isManualOrder) {
      const wallet = await prisma.wallet.findUnique({ where: { userId: cmd.userId } });
      if (!wallet) {
        throw new HttpError(404, 'Wallet not found');
      }

      // SIGNAL_FOLLOW mode: manual trading completely blocked
      if (wallet.strategyMode === 'SIGNAL_FOLLOW') {
        throw new HttpError(
          403,
          'Manual trading is disabled in Signal Follow mode. Enable Barbell Strategy to trade manually.',
          undefined,
          'SIGNAL_FOLLOW_NO_MANUAL',
        );
      }

      // BARBELL mode: enforce 10% max risk
      if (wallet.strategyMode === 'BARBELL') {
        const { getAvailableMarketMargin } = await import('../../wallet/wallet.strategy');
        const { getWalletByUserId } = await import('../../wallet/wallet.service');
        const fullWallet = await getWalletByUserId(cmd.userId);
        const available = await getAvailableMarketMargin(cmd.userId, fullWallet.usdBalance);

        if (new Decimal(cmd.marginUsd).gt(available)) {
          throw new HttpError(
            409,
            `Risk limit exceeded. Barbell Strategy limits market risk to 10%. Available: $${available.toFixed(0)}`,
            undefined,
            'BARBELL_RISK_EXCEEDED',
          );
        }
      }
    }

    const { order, position } = await prisma.$transaction(async tx => {
      const fee = calculateFee(cmd.leverage);
      const feeCurrency = feeCurrencyForMode(cmd.mode);
      await reserveFunds(tx, {
        userId: cmd.userId,
        amount: cmd.marginUsd,
        pool: orderPool,
      });
      if (fee > 0) {
        await consumeUserItemByCode(tx, cmd.userId, feeCurrency, fee);
      }
      const filledPrice = cmd.type === 'MARKET' ? await getCurrentPrice(cmd.symbol) : null;
      const liqBasePrice = filledPrice ?? cmd.price!;
      const liquidationPrice = calculateLiquidationPrice(liqBasePrice, cmd.leverage, cmd.side);
      const order = await tx.order.create({
        data: {
          ...cmd,
          source: cmd.source ?? OrderSource.MARKETPLACE,
          filledPrice,
          fee,
          liquidationPrice,
          triggeredAt: filledPrice ? new Date() : null,
          status: filledPrice ? 'FILLED' : 'PENDING',
        },
      });
      if (cmd.type === 'MARKET') {
        const posPayload = {
          orderId: order.id,
          symbol: cmd.symbol,
          side: cmd.side,
          leverage: cmd.leverage,
          mode: cmd.mode,
          marginUsd: cmd.marginUsd.toString(),
          // fee,
          fee,
          entryPrice: filledPrice!.toString(),
          userId: cmd.userId,
          source: cmd.source ?? OrderSource.MARKETPLACE,
        };
        const position = await createPosition(posPayload, tx);
        return { order, position };
      }
      return { order };
    });
    publisher
      .publish(
        'orders:change',
        JSON.stringify({
          version: 'v1',
          type: 'CREATED',
          payload: order,
          meta: {
            ts: Date.now().toString(),
            source: 'service',
          },
        }),
      )
      .catch(error => {
        logger.error('CRITICAL: Failed to publish order created event', { error });
      });
    if (position) {
      publisher
        .publish(
          'positions:change',
          JSON.stringify({
            version: 'v1',
            type: 'CREATED',
            payload: position,
            meta: {
              ts: Date.now().toString(),
              source: 'service',
            },
          }),
        )
        .catch(error => {
          logger.error('CRITICAL: Failed to publish position created event', { error });
        });
      void sendNotificationEvent({
        userId: position.userId,
        topic: NotificationTopic.TRADE,
        templateKey: 'trade_position_opened',
        data: {
          symbol: position.symbol,
          side: position.side,
          leverage: String(position.leverage),
        },
      });
    }
    logger.info('createOrder.success', { orderId: order.id });
    return order;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Order');
  }
};

export const getOrders = async (req: ListItemRequest, userId: string) => {
  try {
    const { search, query, cursor, limit, sort } = req.query;
    logger.debug('getOrders.start', { search, query, cursor, limit, sort, userId });
    const baseWhere = buildWhere({
      search,
      query,
      searchFields: ['symbol'],
    });
    const orderByRaw = buildOrderBy(sort, ORDER_SORT_CFG, ORDER_CURSOR_DEFAULTS);
    const where = {
      ...baseWhere,
      userId,
    };
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const orders = await listWithCursorKeyset({
      prismaFindMany: prisma.order.findMany,
      sortCfg: ORDER_SORT_CFG,
      cursorDefaults: ORDER_CURSOR_DEFAULTS,
      where,
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
    });
    logger.info('getOrders.success', {
      count: orders.data.length,
      nextCursor: orders.cursor,
    });
    return orders;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Order');
  }
};

export const closeOrder = async (orderId: string, userId: string) => {
  try {
    logger.debug('closeOrder.start', { orderId, userId });
    const updated = await prisma.$transaction(async tx => {
      const updatedOrder = await tx.order.updateManyAndReturn({
        where: { id: orderId, userId, status: OrderStatus.PENDING },
        data: { status: OrderStatus.CANCELED, canceledAt: new Date() },
      });
      if (updatedOrder.length === 0) {
        throw new HttpError(
          409,
          'Order not found or already closed',
          undefined,
          'ORDER_NOT_FOUND_OR_ALREADY_CLOSED',
        );
      }
      const order = updatedOrder[0];
      if (order.fee > 0) {
        const feeCurrency = feeCurrencyForMode(order.mode);
        await addUserItemByCode(tx, userId, feeCurrency, order.fee);
      }
      await releaseFunds(tx, {
        userId,
        amount: order.marginUsd,
        pool: getPoolByOrderSource(order.source),
      });
      return order;
    });
    publisher
      .publish(
        'orders:change',
        JSON.stringify({
          version: 'v1',
          type: 'CANCELED',
          payload: updated,
          meta: {
            ts: Date.now().toString(),
            source: 'service',
          },
        }),
      )
      .catch(error => {
        logger.error('CRITICAL: Failed to publish order canceled event', { error });
      });
    logger.info('closeOrder.success', { orderId });
    return { id: orderId, status: OrderStatus.CANCELED };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Order');
  }
};

export const editOrder = async (orderId: string, userId: string, data: unknown) => {
  try {
    logger.debug('editOrder.start', { orderId, userId, data });
    const cmd = validate(editOrderCommandSchema, data);
    const order = await prisma.$transaction(async tx => {
      const current = await tx.order.findFirst({
        where: { id: orderId, userId, status: OrderStatus.PENDING },
      });
      if (!current || current.price === null) {
        throw new HttpError(
          409,
          'Order not found or already edited',
          undefined,
          'ORDER_NOT_FOUND_OR_NO_LONGER_PENDING',
        );
      }
      validateTPSL(cmd.takeProfitPrice, cmd.stopLossPrice, current.price, current.side);
      const updated = await tx.order.updateManyAndReturn({
        where: { id: orderId, userId, status: OrderStatus.PENDING },
        data: {
          ...cmd,
        },
      });
      if (updated.length === 0) {
        throw new HttpError(409, 'Order not found', undefined, 'ORDER_NO_LONGER_PENDING');
      }
      return updated[0];
    });
    publisher
      .publish(
        'orders:change',
        JSON.stringify({
          version: 'v1',
          type: 'UPDATED',
          payload: order,
          meta: {
            ts: Date.now().toString(),
            source: 'service',
          },
        }),
      )
      .catch(error => {
        logger.error('CRITICAL: Failed to publish order updated event', { error });
      });
    logger.info('editOrder.success', { orderId });
    return { orderId, takeProfitPrice: order.takeProfitPrice, stopLossPrice: order.stopLossPrice };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Order');
  }
};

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
