import {
  MarketOrder,
  MarketOrderSide,
  MarketOrderStatus,
  MarketOrderType,
  MarketItemReservationStatus,
  NotificationTopic,
  Prisma,
  TradePairStatus,
  WalletTransactionType,
} from '@prisma/client';
import prisma from '../../../core/config/db';
import logger from '../../../core/config/logger';
import { HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import {
  createMarketOrderCommandSchema,
  cancelMarketOrderCommandSchema,
  marketBuyCommandSchema,
  marketSellCommandSchema,
} from './market.order.schema';
import {
  MarketOrderView,
  MarketQuoteResult,
  MarketSnapshotView,
  OrderBookEntry,
} from './market.order.types';
import { calculateQuote } from '../engine/matching.engine';
import { reserveFunds, releaseFunds } from '../../wallet/wallet.service';
import { ListItemRequest } from '../../../core/types/schema';
import { buildOrderBy } from '../../../utils/order-by';
import { buildWhere } from '../../../utils/filter-parser';
import { listWithCursorKeyset } from '../../../utils/cursor-helper';
import { MARKET_ORDER_CURSOR_DEFAULTS, MARKET_ORDER_SORT_CFG } from './market.order.config';
import { marketOrderQueue } from './market.order.queue';
import { sendNotificationEvent } from '../../notification/notification.queue';
import { validate } from '../../../utils/validate';

type MarketOrderWithTradePair = Prisma.MarketOrderGetPayload<{
  include: { tradePair: true };
}>;

const buildUnexpiredOpenOrderWhere = (now: Date): Prisma.MarketOrderWhereInput => ({
  status: { in: [MarketOrderStatus.OPEN, MarketOrderStatus.PARTIAL] },
  remainingQty: { gt: 0 },
  OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
});

/**
 * Limit Order oluşturur (BUY veya SELL)
 */
export async function createMarketOrder(cmd: unknown): Promise<{ data: MarketOrderView }> {
  try {
    const data = validate(createMarketOrderCommandSchema, cmd);
    logger.debug('marketOrder.create.start', data);
    const result = await prisma.$transaction(async tx => {
      // 1) TradePair kontrolü
      const tradePair = await tx.tradePair.findUnique({
        where: { id: data.tradePairId },
        include: { baseItem: true, quoteItem: true },
      });

      if (!tradePair || tradePair.status !== TradePairStatus.ACTIVE) {
        throw new HttpError(404, 'Trade pair not found or inactive');
      }

      // 2) LIMIT order için fiyat zorunlu
      if (data.type === 'LIMIT' && !data.price) {
        throw new HttpError(400, 'Price is required for LIMIT orders');
      }

      // 3) Minimum miktar kontrolü
      if (data.quantity < tradePair.minQuantity) {
        throw new HttpError(400, `Minimum quantity is ${tradePair.minQuantity}`);
      }

      const orderExpiresAt = data.type === 'LIMIT' ? (data.expiresAt ?? null) : null;
      if (data.type === 'LIMIT' && orderExpiresAt && orderExpiresAt.getTime() <= Date.now()) {
        throw new HttpError(400, 'expiresAt must be in the future');
      }

      let reservedItemId: string | undefined;
      let reservedAmount: Prisma.Decimal | undefined;

      // 4) Rezervasyonlar
      if (data.side === 'SELL') {
        // SELL: Kullanıcının item'ı olmalı ve rezerve edilmeli
        const userItem = await tx.userItem.findFirst({
          where: {
            userId: data.userId,
            itemId: tradePair.baseItemId,
            level: 0, // Only level 0 items can be traded on marketplace
            quantity: { gte: data.quantity },
          },
        });

        if (!userItem) {
          throw new HttpError(409, 'Insufficient item quantity', undefined, 'INSUFFICIENT_ITEMS');
        }

        // Mevcut market rezervasyonlarını kontrol et
        const existingReservations = await tx.marketItemReservation.aggregate({
          where: {
            userItemId: userItem.id,
            status: MarketItemReservationStatus.ACTIVE,
          },
          _sum: { quantity: true, consumedQuantity: true },
        });

        const reservedQty =
          (existingReservations._sum.quantity ?? 0) -
          (existingReservations._sum.consumedQuantity ?? 0);
        const availableQty = userItem.quantity - reservedQty;

        if (availableQty < data.quantity) {
          throw new HttpError(
            409,
            'Insufficient available quantity',
            undefined,
            'INSUFFICIENT_AVAILABLE_ITEMS',
          );
        }

        reservedItemId = userItem.id;
      } else {
        // BUY: quoteAsset'e göre USD veya Item rezerve et
        if (tradePair.quoteAsset === 'USD') {
          // USD ile ödeme
          if (data.type === 'LIMIT' && data.price) {
            // USD Rezerve et
            const totalAmount = data.price.mul(data.quantity);
            await reserveFunds(
              tx,
              {
                userId: data.userId,
                amount: totalAmount,
                pool: 'TERMINAL',
              },
              {
                type: WalletTransactionType.RESERVE,
                referenceType: 'MARKET_ORDER_CREATE',
                description: `Reserve for ${data.side} ${tradePair.baseItem.itemCode}/${tradePair.quoteItem?.itemCode ?? 'USD'}`,
              },
            );
            reservedAmount = totalAmount;
          }
          // MARKET order için quote hesaplayıp rezerve edeceğiz
          if (data.type === 'MARKET') {
            const quote = await calculateQuote(tx, data.tradePairId, data.side, data.quantity);
            // Market buy için tahmini tutar rezerve edilir
            await reserveFunds(
              tx,
              {
                userId: data.userId,
                amount: quote.estimatedTotal,
                pool: 'TERMINAL',
              },
              {
                type: WalletTransactionType.RESERVE,
                referenceType: 'MARKET_ORDER_CREATE',
                description: `Reserve for Market ${data.side} ${tradePair.baseItem.itemCode}/${
                  tradePair.quoteItem?.itemCode ?? 'USD'
                }`,
              },
            );
            reservedAmount = quote.estimatedTotal;
          }
        } else {
          // ITEM ile ödeme (örn: GOLD ile SILVER almak)
          if (!tradePair.quoteItemId) {
            throw new HttpError(400, 'Quote item not configured for this pair');
          }

          // Quote item miktarını hesapla
          let quoteItemQuantity: number;
          if (data.type === 'LIMIT' && data.price) {
            // price = kaç quote item per base item
            quoteItemQuantity = Math.ceil(data.price.mul(data.quantity).toNumber());
          } else {
            // MARKET order için quote hesapla
            const quote = await calculateQuote(tx, data.tradePairId, 'BUY', data.quantity);
            if (quote.availableQuantity < data.quantity) {
              throw new HttpError(409, 'Not enough sell orders in market');
            }
            quoteItemQuantity = Math.ceil(quote.estimatedTotal.toNumber());
          }

          // Kullanıcının quote item'ı var mı kontrol et
          const buyerQuoteItem = await tx.userItem.findFirst({
            where: {
              userId: data.userId,
              itemId: tradePair.quoteItemId,
              level: 0, // Only level 0 items can be used as quote currency
              quantity: { gte: quoteItemQuantity },
            },
          });

          if (!buyerQuoteItem) {
            throw new HttpError(
              409,
              `Insufficient ${tradePair.quoteItem?.name ?? 'quote item'} quantity`,
              undefined,
              'INSUFFICIENT_QUOTE_ITEMS',
            );
          }

          // Mevcut rezervasyonları kontrol et
          const existingReservations = await tx.marketItemReservation.aggregate({
            where: {
              userItemId: buyerQuoteItem.id,
              status: MarketItemReservationStatus.ACTIVE,
            },
            _sum: { quantity: true, consumedQuantity: true },
          });

          const reservedQty =
            (existingReservations._sum.quantity ?? 0) -
            (existingReservations._sum.consumedQuantity ?? 0);
          const availableQty = buyerQuoteItem.quantity - reservedQty;

          if (availableQty < quoteItemQuantity) {
            throw new HttpError(
              409,
              `Insufficient available ${tradePair.quoteItem?.name ?? 'quote item'} quantity`,
              undefined,
              'INSUFFICIENT_AVAILABLE_QUOTE_ITEMS',
            );
          }

          reservedItemId = buyerQuoteItem.id;
          reservedAmount = new Prisma.Decimal(quoteItemQuantity);
        }
      }

      // 5) Order oluştur
      const order = await tx.marketOrder.create({
        data: {
          userId: data.userId,
          tradePairId: data.tradePairId,
          side: data.side as MarketOrderSide,
          type: data.type as MarketOrderType,
          status: MarketOrderStatus.OPEN,
          price: data.price ?? null,
          quantity: data.quantity,
          filledQuantity: 0,
          remainingQty: data.quantity,
          expiresAt: orderExpiresAt,
          reservedItemId: reservedItemId ?? null,
          reservedAmount: reservedAmount ?? null,
        },
      });

      // 5.1) SELL için base item reservation oluştur
      if (data.side === 'SELL' && reservedItemId) {
        await tx.marketItemReservation.create({
          data: {
            userId: data.userId,
            itemId: tradePair.baseItemId,
            userItemId: reservedItemId,
            marketOrderId: order.id,
            quantity: data.quantity,
            consumedQuantity: 0,
            status: MarketItemReservationStatus.ACTIVE,
          },
        });
      }

      // 5.2) BUY + ITEM quote için quote item reservation oluştur
      if (
        data.side === 'BUY' &&
        tradePair.quoteAsset === 'ITEM' &&
        reservedItemId &&
        tradePair.quoteItemId
      ) {
        await tx.marketItemReservation.create({
          data: {
            userId: data.userId,
            itemId: tradePair.quoteItemId,
            userItemId: reservedItemId,
            marketOrderId: order.id,
            quantity: reservedAmount?.toNumber() ?? 0,
            consumedQuantity: 0,
            status: MarketItemReservationStatus.ACTIVE,
          },
        });
      }

      // 6) Matching Engine'i çağır - ASYNC WORKER'a DEVRET
      // const matchResult = await matchOrder(tx, order, tradePair);
      // Eski senkron yapı yerine queue'ya ekliyoruz.
      // Notification veya Trade işlemleri Worker tarafında yapılacak.

      return await tx.marketOrder.findUnique({ where: { id: order.id } });
    });

    if (!result) {
      throw new HttpError(500, 'Order creation failed');
    }

    // Queue'ya ekle
    await marketOrderQueue.add('match-order', {
      orderId: result.id,
      tradePairId: result.tradePairId,
    });

    logger.info('marketOrder.create.success', { orderId: result.id });

    if (result.type === 'LIMIT') {
      void sendNotificationEvent({
        userId: result.userId,
        topic: NotificationTopic.MARKETPLACE,
        templateKey: 'marketplace_order_created',
        data: {
          orderId: result.id,
          tradePairId: result.tradePairId,
          side: result.side,
          quantity: String(result.quantity),
          price: result.price?.toString() ?? '',
          expiresAt: result.expiresAt?.toISOString() ?? 'never',
        },
      }).catch(error => {
        logger.error('marketOrder.create.notification.failed', { orderId: result.id, error });
      });
    }

    return {
      data: mapOrderToView(result),
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'MarketOrder');
  }
}

/**
 * Order iptal eder
 */
export async function cancelMarketOrder(cmd: unknown): Promise<void> {
  try {
    const data = validate(cancelMarketOrderCommandSchema, cmd);
    logger.debug('marketOrder.cancel.start', data);

    const order = await prisma.marketOrder.findUnique({
      where: { id: data.orderId },
      include: { tradePair: true },
    });

    if (!order) {
      throw new HttpError(404, 'Order not found');
    }

    if (order.status === 'FILLED' || order.status === 'CANCELLED') {
      throw new HttpError(409, `Order is already ${order.status.toLowerCase()}`);
    }

    if (order.userId !== data.userId) {
      throw new HttpError(403, 'You can only cancel your own orders');
    }

    const cancelledAt = new Date();
    const cancelled = await prisma.$transaction(tx => cancelMarketOrderTx(tx, order, cancelledAt));
    if (!cancelled) {
      throw new HttpError(409, 'Order is already closed');
    }

    logger.info('marketOrder.cancel.success', { orderId: order.id });
    void sendNotificationEvent({
      userId: order.userId,
      topic: NotificationTopic.MARKETPLACE,
      templateKey: 'marketplace_order_cancelled',
      data: {
        orderId: order.id,
        tradePairId: order.tradePairId,
        side: order.side,
        quantity: String(order.quantity),
        cancelledAt: cancelledAt.toISOString(),
      },
    }).catch(error => {
      logger.error('marketOrder.cancel.notification.failed', { orderId: order.id, error });
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'MarketOrder');
  }
}

/**
 * System-level cancel (e.g. expiration job)
 */
export async function cancelMarketOrderBySystem(
  orderId: string,
  cancelledAt: Date = new Date(),
): Promise<boolean> {
  try {
    const order = await prisma.marketOrder.findUnique({
      where: { id: orderId },
      include: { tradePair: true },
    });

    if (!order) return false;
    if (order.status === 'FILLED' || order.status === 'CANCELLED') return false;

    const cancelled = await prisma.$transaction(tx => cancelMarketOrderTx(tx, order, cancelledAt));
    if (cancelled) {
      logger.info('marketOrder.cancel.system.success', { orderId: order.id });
    }
    return cancelled;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'MarketOrder');
  }
}

async function cancelMarketOrderTx(
  tx: Prisma.TransactionClient,
  order: MarketOrderWithTradePair,
  cancelledAt: Date,
): Promise<boolean> {
  const claim = await tx.marketOrder.updateMany({
    where: {
      id: order.id,
      status: { in: [MarketOrderStatus.OPEN, MarketOrderStatus.PARTIAL] },
    },
    data: {
      status: MarketOrderStatus.CANCELLED,
      cancelledAt,
    },
  });

  if (claim.count === 0) {
    return false;
  }

  // BUY side reservation cleanup
  if (order.side === 'BUY' && order.reservedAmount) {
    if (order.tradePair.quoteAsset === 'USD') {
      // reservedAmount field already represents currently locked (remaining) amount.
      // On cancel, release all remaining reservation back to available balance.
      if (order.reservedAmount.gt(0)) {
        await releaseFunds(tx, {
          userId: order.userId,
          amount: order.reservedAmount,
          pool: 'TERMINAL',
        });
      }
    } else {
      await tx.marketItemReservation.updateMany({
        where: {
          marketOrderId: order.id,
          status: MarketItemReservationStatus.ACTIVE,
        },
        data: {
          status: MarketItemReservationStatus.CANCELLED,
        },
      });
    }
  }

  // SELL side base-item reservation cleanup
  if (order.side === 'SELL') {
    await tx.marketItemReservation.updateMany({
      where: {
        marketOrderId: order.id,
        status: MarketItemReservationStatus.ACTIVE,
      },
      data: {
        status: MarketItemReservationStatus.CANCELLED,
      },
    });
  }

  return true;
}

/**
 * Market Buy - En ucuzdan anında al
 */
export async function marketBuy(cmd: unknown): Promise<{ data: MarketOrderView }> {
  const data = validate(marketBuyCommandSchema, cmd);
  return createMarketOrder({
    ...data,
    side: 'BUY',
    type: 'MARKET',
  });
}

/**
 * Market Sell - En pahalıdan anında sat
 */
export async function marketSell(cmd: unknown): Promise<{ data: MarketOrderView }> {
  const data = validate(marketSellCommandSchema, cmd);
  return createMarketOrder({
    ...data,
    side: 'SELL',
    type: 'MARKET',
  });
}

/**
 * Quote hesaplar (DB'ye yazmadan maliyet tahmini)
 */
export async function getMarketQuote(
  tradePairId: string,
  side: MarketOrderSide,
  quantity: number,
): Promise<MarketQuoteResult> {
  try {
    logger.debug('marketOrder.quote.start', { tradePairId, side, quantity });

    const quote = await prisma.$transaction(async tx => {
      const tradePair = await tx.tradePair.findUnique({ where: { id: tradePairId } });
      if (!tradePair || tradePair.status !== TradePairStatus.ACTIVE) {
        throw new HttpError(404, 'Trade pair not found or inactive');
      }

      return calculateQuote(tx, tradePairId, side, quantity);
    });

    return {
      tradePairId,
      side,
      quantity,
      estimatedPrice: quote.estimatedPrice.toString(),
      estimatedTotal: quote.estimatedTotal.toString(),
      availableQuantity: quote.availableQuantity,
      fills: quote.fills.map(f => ({
        price: f.price.toString(),
        quantity: f.quantity,
        total: f.total.toString(),
      })),
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'MarketOrder');
  }
}

/**
 * Market Snapshot (UI polling için)
 */
export async function getMarketSnapshot(tradePairId: string): Promise<MarketSnapshotView> {
  try {
    logger.debug('marketOrder.snapshot.start', { tradePairId });

    const tradePair = await prisma.tradePair.findUnique({
      where: { id: tradePairId },
      include: { baseItem: true },
    });

    if (!tradePair) {
      throw new HttpError(404, 'Trade pair not found');
    }

    const now = new Date();

    // Order book aggregation
    const [bids, asks] = await Promise.all([
      prisma.marketOrder.groupBy({
        by: ['price'],
        where: {
          tradePairId,
          side: 'BUY',
          ...buildUnexpiredOpenOrderWhere(now),
        },
        _sum: { remainingQty: true },
        _count: { id: true },
        orderBy: { price: 'desc' },
        take: 20,
      }),
      prisma.marketOrder.groupBy({
        by: ['price'],
        where: {
          tradePairId,
          side: 'SELL',
          ...buildUnexpiredOpenOrderWhere(now),
        },
        _sum: { remainingQty: true },
        _count: { id: true },
        orderBy: { price: 'asc' },
        take: 20,
      }),
    ]);

    const bidEntries: OrderBookEntry[] = bids
      .filter(b => b.price !== null)
      .map(b => ({
        price: b.price!.toString(),
        quantity: b._sum.remainingQty ?? 0,
        orderCount: b._count.id,
      }));

    const askEntries: OrderBookEntry[] = asks
      .filter(a => a.price !== null)
      .map(a => ({
        price: a.price!.toString(),
        quantity: a._sum.remainingQty ?? 0,
        orderCount: a._count.id,
      }));

    // Total available quantities
    const totalBuyQty = bidEntries.reduce((sum, b) => sum + b.quantity, 0);
    const totalSellQty = askEntries.reduce((sum, a) => sum + a.quantity, 0);

    return {
      tradePairId,
      baseItemName: tradePair.baseItem.name,
      quoteAsset: tradePair.quoteAsset,
      lastPrice: tradePair.lastPrice?.toString() ?? null,
      volume24h: tradePair.volume24h.toString(),
      priceChange24h: tradePair.priceChange24h.toString(),
      high24h: tradePair.high24h?.toString() ?? null,
      low24h: tradePair.low24h?.toString() ?? null,
      bestBid: bidEntries[0]?.price ?? null,
      bestAsk: askEntries[0]?.price ?? null,
      bids: bidEntries,
      asks: askEntries,
      availableForSale: totalSellQty,
      availableForBuy: totalBuyQty,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'MarketOrder');
  }
}

/**
 * Kullanıcının emirlerini listeler
 */
export async function listUserOrders(req: ListItemRequest, userId: string) {
  const { search, query, sort, cursor, limit } = req.query;

  try {
    logger.debug('marketOrder.list.start', { userId, cursor, limit, sort });

    const baseWhere = buildWhere({ search, query, searchFields: [] });
    const where: Prisma.MarketOrderWhereInput = {
      ...baseWhere,
      userId,
    };

    const orderByRaw = buildOrderBy(sort, MARKET_ORDER_SORT_CFG, MARKET_ORDER_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));

    const result = await listWithCursorKeyset<
      Prisma.MarketOrderWhereInput,
      MarketOrder,
      MarketOrderView
    >({
      prismaFindMany: args => prisma.marketOrder.findMany(args as Prisma.MarketOrderFindManyArgs),
      sortCfg: MARKET_ORDER_SORT_CFG,
      cursorDefaults: MARKET_ORDER_CURSOR_DEFAULTS,
      where,
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
      mapRow: mapOrderToView,
    });

    logger.info('marketOrder.list.success', { count: result.data.length });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'MarketOrder');
  }
}

// Helper function
function mapOrderToView(order: MarketOrder): MarketOrderView {
  return {
    id: order.id,
    userId: order.userId,
    tradePairId: order.tradePairId,
    side: order.side,
    type: order.type,
    status: order.status,
    price: order.price?.toString() ?? null,
    quantity: order.quantity,
    filledQuantity: order.filledQuantity,
    remainingQty: order.remainingQty,
    expiresAt: order.expiresAt,
    createdAt: order.createdAt,
    filledAt: order.filledAt,
    cancelledAt: order.cancelledAt,
  };
}
