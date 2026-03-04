"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createMarketOrder = createMarketOrder;
exports.cancelMarketOrder = cancelMarketOrder;
exports.cancelMarketOrderBySystem = cancelMarketOrderBySystem;
exports.marketBuy = marketBuy;
exports.marketSell = marketSell;
exports.getMarketQuote = getMarketQuote;
exports.getMarketSnapshot = getMarketSnapshot;
exports.listUserOrders = listUserOrders;
const client_1 = require("@prisma/client");
const db_1 = __importDefault(require("../../../core/config/db"));
const logger_1 = __importDefault(require("../../../core/config/logger"));
const error_1 = require("../../../core/types/error");
const problems_1 = require("../../../utils/problems");
const market_order_schema_1 = require("./market.order.schema");
const matching_engine_1 = require("../engine/matching.engine");
const wallet_service_1 = require("../../wallet/wallet.service");
const order_by_1 = require("../../../utils/order-by");
const filter_parser_1 = require("../../../utils/filter-parser");
const cursor_helper_1 = require("../../../utils/cursor-helper");
const market_order_config_1 = require("./market.order.config");
const market_order_queue_1 = require("./market.order.queue");
const notification_queue_1 = require("../../notification/notification.queue");
const validate_1 = require("../../../utils/validate");
const buildUnexpiredOpenOrderWhere = (now) => ({
    status: { in: [client_1.MarketOrderStatus.OPEN, client_1.MarketOrderStatus.PARTIAL] },
    remainingQty: { gt: 0 },
    OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
});
/**
 * Limit Order oluşturur (BUY veya SELL)
 */
async function createMarketOrder(cmd) {
    try {
        const data = (0, validate_1.validate)(market_order_schema_1.createMarketOrderCommandSchema, cmd);
        logger_1.default.debug('marketOrder.create.start', data);
        const result = await db_1.default.$transaction(async (tx) => {
            // 1) TradePair kontrolü
            const tradePair = await tx.tradePair.findUnique({
                where: { id: data.tradePairId },
                include: { baseItem: true, quoteItem: true },
            });
            if (!tradePair || tradePair.status !== client_1.TradePairStatus.ACTIVE) {
                throw new error_1.HttpError(404, 'Trade pair not found or inactive');
            }
            // 2) LIMIT order için fiyat zorunlu
            if (data.type === 'LIMIT' && !data.price) {
                throw new error_1.HttpError(400, 'Price is required for LIMIT orders');
            }
            // 3) Minimum miktar kontrolü
            if (data.quantity < tradePair.minQuantity) {
                throw new error_1.HttpError(400, `Minimum quantity is ${tradePair.minQuantity}`);
            }
            const orderExpiresAt = data.type === 'LIMIT' ? (data.expiresAt ?? null) : null;
            if (data.type === 'LIMIT' && orderExpiresAt && orderExpiresAt.getTime() <= Date.now()) {
                throw new error_1.HttpError(400, 'expiresAt must be in the future');
            }
            let reservedItemId;
            let reservedAmount;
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
                    throw new error_1.HttpError(409, 'Insufficient item quantity', undefined, 'INSUFFICIENT_ITEMS');
                }
                // Mevcut market rezervasyonlarını kontrol et
                const existingReservations = await tx.marketItemReservation.aggregate({
                    where: {
                        userItemId: userItem.id,
                        status: client_1.MarketItemReservationStatus.ACTIVE,
                    },
                    _sum: { quantity: true, consumedQuantity: true },
                });
                const reservedQty = (existingReservations._sum.quantity ?? 0) -
                    (existingReservations._sum.consumedQuantity ?? 0);
                const availableQty = userItem.quantity - reservedQty;
                if (availableQty < data.quantity) {
                    throw new error_1.HttpError(409, 'Insufficient available quantity', undefined, 'INSUFFICIENT_AVAILABLE_ITEMS');
                }
                reservedItemId = userItem.id;
            }
            else {
                // BUY: quoteAsset'e göre USD veya Item rezerve et
                if (tradePair.quoteAsset === 'USD') {
                    // USD ile ödeme
                    if (data.type === 'LIMIT' && data.price) {
                        // USD Rezerve et
                        const totalAmount = data.price.mul(data.quantity);
                        await (0, wallet_service_1.reserveFunds)(tx, {
                            userId: data.userId,
                            amount: totalAmount,
                            pool: 'TERMINAL',
                        }, {
                            type: client_1.WalletTransactionType.RESERVE,
                            referenceType: 'MARKET_ORDER_CREATE',
                            description: `Reserve for ${data.side} ${tradePair.baseItem.itemCode}/${tradePair.quoteItem?.itemCode ?? 'USD'}`,
                        });
                        reservedAmount = totalAmount;
                    }
                    // MARKET order için quote hesaplayıp rezerve edeceğiz
                    if (data.type === 'MARKET') {
                        const quote = await (0, matching_engine_1.calculateQuote)(tx, data.tradePairId, data.side, data.quantity);
                        // Market buy için tahmini tutar rezerve edilir
                        await (0, wallet_service_1.reserveFunds)(tx, {
                            userId: data.userId,
                            amount: quote.estimatedTotal,
                            pool: 'TERMINAL',
                        }, {
                            type: client_1.WalletTransactionType.RESERVE,
                            referenceType: 'MARKET_ORDER_CREATE',
                            description: `Reserve for Market ${data.side} ${tradePair.baseItem.itemCode}/${tradePair.quoteItem?.itemCode ?? 'USD'}`,
                        });
                        reservedAmount = quote.estimatedTotal;
                    }
                }
                else {
                    // ITEM ile ödeme (örn: GOLD ile SILVER almak)
                    if (!tradePair.quoteItemId) {
                        throw new error_1.HttpError(400, 'Quote item not configured for this pair');
                    }
                    // Quote item miktarını hesapla
                    let quoteItemQuantity;
                    if (data.type === 'LIMIT' && data.price) {
                        // price = kaç quote item per base item
                        quoteItemQuantity = Math.ceil(data.price.mul(data.quantity).toNumber());
                    }
                    else {
                        // MARKET order için quote hesapla
                        const quote = await (0, matching_engine_1.calculateQuote)(tx, data.tradePairId, 'BUY', data.quantity);
                        if (quote.availableQuantity < data.quantity) {
                            throw new error_1.HttpError(409, 'Not enough sell orders in market');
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
                        throw new error_1.HttpError(409, `Insufficient ${tradePair.quoteItem?.name ?? 'quote item'} quantity`, undefined, 'INSUFFICIENT_QUOTE_ITEMS');
                    }
                    // Mevcut rezervasyonları kontrol et
                    const existingReservations = await tx.marketItemReservation.aggregate({
                        where: {
                            userItemId: buyerQuoteItem.id,
                            status: client_1.MarketItemReservationStatus.ACTIVE,
                        },
                        _sum: { quantity: true, consumedQuantity: true },
                    });
                    const reservedQty = (existingReservations._sum.quantity ?? 0) -
                        (existingReservations._sum.consumedQuantity ?? 0);
                    const availableQty = buyerQuoteItem.quantity - reservedQty;
                    if (availableQty < quoteItemQuantity) {
                        throw new error_1.HttpError(409, `Insufficient available ${tradePair.quoteItem?.name ?? 'quote item'} quantity`, undefined, 'INSUFFICIENT_AVAILABLE_QUOTE_ITEMS');
                    }
                    reservedItemId = buyerQuoteItem.id;
                    reservedAmount = new client_1.Prisma.Decimal(quoteItemQuantity);
                }
            }
            // 5) Order oluştur
            const order = await tx.marketOrder.create({
                data: {
                    userId: data.userId,
                    tradePairId: data.tradePairId,
                    side: data.side,
                    type: data.type,
                    status: client_1.MarketOrderStatus.OPEN,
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
                        status: client_1.MarketItemReservationStatus.ACTIVE,
                    },
                });
            }
            // 5.2) BUY + ITEM quote için quote item reservation oluştur
            if (data.side === 'BUY' &&
                tradePair.quoteAsset === 'ITEM' &&
                reservedItemId &&
                tradePair.quoteItemId) {
                await tx.marketItemReservation.create({
                    data: {
                        userId: data.userId,
                        itemId: tradePair.quoteItemId,
                        userItemId: reservedItemId,
                        marketOrderId: order.id,
                        quantity: reservedAmount?.toNumber() ?? 0,
                        consumedQuantity: 0,
                        status: client_1.MarketItemReservationStatus.ACTIVE,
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
            throw new error_1.HttpError(500, 'Order creation failed');
        }
        // Queue'ya ekle
        await market_order_queue_1.marketOrderQueue.add('match-order', {
            orderId: result.id,
            tradePairId: result.tradePairId,
        });
        logger_1.default.info('marketOrder.create.success', { orderId: result.id });
        if (result.type === 'LIMIT') {
            void (0, notification_queue_1.sendNotificationEvent)({
                userId: result.userId,
                topic: client_1.NotificationTopic.MARKETPLACE,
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
                logger_1.default.error('marketOrder.create.notification.failed', { orderId: result.id, error });
            });
        }
        return {
            data: mapOrderToView(result),
        };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'MarketOrder');
    }
}
/**
 * Order iptal eder
 */
async function cancelMarketOrder(cmd) {
    try {
        const data = (0, validate_1.validate)(market_order_schema_1.cancelMarketOrderCommandSchema, cmd);
        logger_1.default.debug('marketOrder.cancel.start', data);
        const order = await db_1.default.marketOrder.findUnique({
            where: { id: data.orderId },
            include: { tradePair: true },
        });
        if (!order) {
            throw new error_1.HttpError(404, 'Order not found');
        }
        if (order.status === 'FILLED' || order.status === 'CANCELLED') {
            throw new error_1.HttpError(409, `Order is already ${order.status.toLowerCase()}`);
        }
        if (order.userId !== data.userId) {
            throw new error_1.HttpError(403, 'You can only cancel your own orders');
        }
        const cancelledAt = new Date();
        const cancelled = await db_1.default.$transaction(tx => cancelMarketOrderTx(tx, order, cancelledAt));
        if (!cancelled) {
            throw new error_1.HttpError(409, 'Order is already closed');
        }
        logger_1.default.info('marketOrder.cancel.success', { orderId: order.id });
        void (0, notification_queue_1.sendNotificationEvent)({
            userId: order.userId,
            topic: client_1.NotificationTopic.MARKETPLACE,
            templateKey: 'marketplace_order_cancelled',
            data: {
                orderId: order.id,
                tradePairId: order.tradePairId,
                side: order.side,
                quantity: String(order.quantity),
                cancelledAt: cancelledAt.toISOString(),
            },
        }).catch(error => {
            logger_1.default.error('marketOrder.cancel.notification.failed', { orderId: order.id, error });
        });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'MarketOrder');
    }
}
/**
 * System-level cancel (e.g. expiration job)
 */
async function cancelMarketOrderBySystem(orderId, cancelledAt = new Date()) {
    try {
        const order = await db_1.default.marketOrder.findUnique({
            where: { id: orderId },
            include: { tradePair: true },
        });
        if (!order)
            return false;
        if (order.status === 'FILLED' || order.status === 'CANCELLED')
            return false;
        const cancelled = await db_1.default.$transaction(tx => cancelMarketOrderTx(tx, order, cancelledAt));
        if (cancelled) {
            logger_1.default.info('marketOrder.cancel.system.success', { orderId: order.id });
        }
        return cancelled;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'MarketOrder');
    }
}
async function cancelMarketOrderTx(tx, order, cancelledAt) {
    const claim = await tx.marketOrder.updateMany({
        where: {
            id: order.id,
            status: { in: [client_1.MarketOrderStatus.OPEN, client_1.MarketOrderStatus.PARTIAL] },
        },
        data: {
            status: client_1.MarketOrderStatus.CANCELLED,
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
                await (0, wallet_service_1.releaseFunds)(tx, {
                    userId: order.userId,
                    amount: order.reservedAmount,
                    pool: 'TERMINAL',
                });
            }
        }
        else {
            await tx.marketItemReservation.updateMany({
                where: {
                    marketOrderId: order.id,
                    status: client_1.MarketItemReservationStatus.ACTIVE,
                },
                data: {
                    status: client_1.MarketItemReservationStatus.CANCELLED,
                },
            });
        }
    }
    // SELL side base-item reservation cleanup
    if (order.side === 'SELL') {
        await tx.marketItemReservation.updateMany({
            where: {
                marketOrderId: order.id,
                status: client_1.MarketItemReservationStatus.ACTIVE,
            },
            data: {
                status: client_1.MarketItemReservationStatus.CANCELLED,
            },
        });
    }
    return true;
}
/**
 * Market Buy - En ucuzdan anında al
 */
async function marketBuy(cmd) {
    const data = (0, validate_1.validate)(market_order_schema_1.marketBuyCommandSchema, cmd);
    return createMarketOrder({
        ...data,
        side: 'BUY',
        type: 'MARKET',
    });
}
/**
 * Market Sell - En pahalıdan anında sat
 */
async function marketSell(cmd) {
    const data = (0, validate_1.validate)(market_order_schema_1.marketSellCommandSchema, cmd);
    return createMarketOrder({
        ...data,
        side: 'SELL',
        type: 'MARKET',
    });
}
/**
 * Quote hesaplar (DB'ye yazmadan maliyet tahmini)
 */
async function getMarketQuote(tradePairId, side, quantity) {
    try {
        logger_1.default.debug('marketOrder.quote.start', { tradePairId, side, quantity });
        const quote = await db_1.default.$transaction(async (tx) => {
            const tradePair = await tx.tradePair.findUnique({ where: { id: tradePairId } });
            if (!tradePair || tradePair.status !== client_1.TradePairStatus.ACTIVE) {
                throw new error_1.HttpError(404, 'Trade pair not found or inactive');
            }
            return (0, matching_engine_1.calculateQuote)(tx, tradePairId, side, quantity);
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
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'MarketOrder');
    }
}
/**
 * Market Snapshot (UI polling için)
 */
async function getMarketSnapshot(tradePairId) {
    try {
        logger_1.default.debug('marketOrder.snapshot.start', { tradePairId });
        const tradePair = await db_1.default.tradePair.findUnique({
            where: { id: tradePairId },
            include: { baseItem: true },
        });
        if (!tradePair) {
            throw new error_1.HttpError(404, 'Trade pair not found');
        }
        const now = new Date();
        // Order book aggregation
        const [bids, asks] = await Promise.all([
            db_1.default.marketOrder.groupBy({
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
            db_1.default.marketOrder.groupBy({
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
        const bidEntries = bids
            .filter(b => b.price !== null)
            .map(b => ({
            price: b.price.toString(),
            quantity: b._sum.remainingQty ?? 0,
            orderCount: b._count.id,
        }));
        const askEntries = asks
            .filter(a => a.price !== null)
            .map(a => ({
            price: a.price.toString(),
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
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'MarketOrder');
    }
}
/**
 * Kullanıcının emirlerini listeler
 */
async function listUserOrders(req, userId) {
    const { search, query, sort, cursor, limit } = req.query;
    try {
        logger_1.default.debug('marketOrder.list.start', { userId, cursor, limit, sort });
        const baseWhere = (0, filter_parser_1.buildWhere)({ search, query, searchFields: [] });
        const where = {
            ...baseWhere,
            userId,
        };
        const orderByRaw = (0, order_by_1.buildOrderBy)(sort, market_order_config_1.MARKET_ORDER_SORT_CFG, market_order_config_1.MARKET_ORDER_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: args => db_1.default.marketOrder.findMany(args),
            sortCfg: market_order_config_1.MARKET_ORDER_SORT_CFG,
            cursorDefaults: market_order_config_1.MARKET_ORDER_CURSOR_DEFAULTS,
            where,
            orderByRaw,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
            mapRow: mapOrderToView,
        });
        logger_1.default.info('marketOrder.list.success', { count: result.data.length });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'MarketOrder');
    }
}
// Helper function
function mapOrderToView(order) {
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
//# sourceMappingURL=market.order.service.js.map