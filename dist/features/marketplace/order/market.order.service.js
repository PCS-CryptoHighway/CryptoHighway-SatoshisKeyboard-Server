"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createMarketOrder = createMarketOrder;
exports.cancelMarketOrder = cancelMarketOrder;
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
const permission_service_1 = require("../../../core/services/permission.service");
const market_order_schema_1 = require("./market.order.schema");
const matching_engine_1 = require("../engine/matching.engine");
const wallet_service_1 = require("../../wallet/wallet.service");
const user_item_service_1 = require("../../user/item/user.item.service");
const order_by_1 = require("../../../utils/order-by");
const filter_parser_1 = require("../../../utils/filter-parser");
const cursor_helper_1 = require("../../../utils/cursor-helper");
const market_order_config_1 = require("./market.order.config");
/**
 * Limit Order oluşturur (BUY veya SELL)
 */
async function createMarketOrder(cmd) {
    try {
        const data = market_order_schema_1.createMarketOrderCommandSchema.parse(cmd);
        logger_1.default.debug('marketOrder.create.start', data);
        (0, permission_service_1.ensurePermission)('marketplace/CREATE_ORDER', { allowRoles: ['USER', 'ADMIN'] });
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
            let reservedItemId;
            let reservedAmount;
            // 4) Rezervasyonlar
            if (data.side === 'SELL') {
                // SELL: Kullanıcının item'ı olmalı ve rezerve edilmeli
                const userItem = await tx.userItem.findFirst({
                    where: {
                        userId: data.userId,
                        itemId: tradePair.baseItemId,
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
                        const totalCost = data.price.mul(data.quantity);
                        await (0, wallet_service_1.reserveFunds)(tx, {
                            userId: data.userId,
                            currency: 'USD',
                            amount: totalCost,
                        });
                        reservedAmount = totalCost;
                    }
                    // MARKET order için quote hesaplayıp rezerve edeceğiz
                    if (data.type === 'MARKET') {
                        const quote = await (0, matching_engine_1.calculateQuote)(tx, data.tradePairId, 'BUY', data.quantity);
                        if (quote.availableQuantity < data.quantity) {
                            throw new error_1.HttpError(409, 'Not enough sell orders in market');
                        }
                        await (0, wallet_service_1.reserveFunds)(tx, {
                            userId: data.userId,
                            currency: 'USD',
                            amount: quote.estimatedTotal,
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
            // 6) Matching Engine'i çağır
            const matchResult = await (0, matching_engine_1.matchOrder)(tx, order, tradePair);
            // 7) Eşleşen emirler için trade oluştur ve transfer yap
            for (const match of matchResult.matchedOrders) {
                const oppositeOrder = await tx.marketOrder.findUnique({
                    where: { id: match.oppositeOrderId },
                });
                if (!oppositeOrder)
                    continue;
                // ⚠️ Self-trade engeli: Kendi emrinle eşleşemezsin
                if (oppositeOrder.userId === order.userId) {
                    logger_1.default.warn('marketOrder.selfTrade.prevented', {
                        orderId: order.id,
                        oppositeOrderId: oppositeOrder.id,
                    });
                    continue;
                }
                const buyerId = order.side === 'BUY' ? order.userId : oppositeOrder.userId;
                const sellerId = order.side === 'SELL' ? order.userId : oppositeOrder.userId;
                const buyOrderId = order.side === 'BUY' ? order.id : oppositeOrder.id;
                const sellOrderId = order.side === 'SELL' ? order.id : oppositeOrder.id;
                // Trade kaydı oluştur
                await tx.marketTrade.create({
                    data: {
                        tradePairId: data.tradePairId,
                        buyOrderId,
                        sellOrderId,
                        buyerId,
                        sellerId,
                        price: match.price,
                        quantity: match.matchedQuantity,
                        totalAmount: match.price.mul(match.matchedQuantity),
                    },
                });
                // Base Item transferi (Seller -> Buyer)
                const sellerUserItem = await tx.userItem.findFirst({
                    where: { userId: sellerId, itemId: tradePair.baseItemId },
                });
                if (sellerUserItem) {
                    await (0, user_item_service_1.transferUserItem)(tx, {
                        fromUserItemId: sellerUserItem.id,
                        toUserId: buyerId,
                        itemId: tradePair.baseItemId,
                        quantity: match.matchedQuantity,
                    });
                }
                // Quote transferi (Buyer -> Seller)
                if (tradePair.quoteAsset === 'USD') {
                    // USD transferi
                    const totalUsd = match.price.mul(match.matchedQuantity);
                    await (0, wallet_service_1.transferOneToOneFunds)(tx, {
                        fromUserId: buyerId,
                        toUserId: sellerId,
                        currency: 'USD',
                        amount: totalUsd,
                        source: 'RESERVED',
                    });
                }
                else {
                    // ITEM transferi (örn: GOLD transferi)
                    const quoteItemQuantity = Math.ceil(match.price.mul(match.matchedQuantity).toNumber());
                    const buyerQuoteItem = await tx.userItem.findFirst({
                        where: { userId: buyerId, itemId: tradePair.quoteItemId },
                    });
                    if (buyerQuoteItem) {
                        await (0, user_item_service_1.transferUserItem)(tx, {
                            fromUserItemId: buyerQuoteItem.id,
                            toUserId: sellerId,
                            itemId: tradePair.quoteItemId,
                            quantity: quoteItemQuantity,
                        });
                    }
                    // Buyer'ın quote item reservation'ını consume et
                    const buyOrder = order.side === 'BUY' ? order : oppositeOrder;
                    await tx.marketItemReservation.updateMany({
                        where: { marketOrderId: buyOrder.id, status: client_1.MarketItemReservationStatus.ACTIVE },
                        data: {
                            consumedQuantity: { increment: quoteItemQuantity },
                        },
                    });
                }
                // Seller'ın base item reservation'ını consume et
                const sellOrder = order.side === 'SELL' ? order : oppositeOrder;
                await tx.marketItemReservation.updateMany({
                    where: { marketOrderId: sellOrder.id, status: client_1.MarketItemReservationStatus.ACTIVE },
                    data: {
                        consumedQuantity: { increment: match.matchedQuantity },
                        status: sellOrder.remainingQty === 0
                            ? client_1.MarketItemReservationStatus.CONSUMED
                            : client_1.MarketItemReservationStatus.ACTIVE,
                    },
                });
            }
            // 8) TradePair stats güncelle (lastPrice, volume, high24h, low24h)
            if (matchResult.matchedOrders.length > 0) {
                const lastMatch = matchResult.matchedOrders[matchResult.matchedOrders.length - 1];
                const totalVolume = matchResult.matchedOrders.reduce((sum, m) => sum.add(m.price.mul(m.matchedQuantity)), new client_1.Prisma.Decimal(0));
                // high24h ve low24h için tüm eşleşmelerdeki fiyatları kontrol et
                const tradePrices = matchResult.matchedOrders.map(m => m.price);
                const maxTradePrice = tradePrices.reduce((max, p) => p.gt(max) ? p : max, tradePrices[0]);
                const minTradePrice = tradePrices.reduce((min, p) => p.lt(min) ? p : min, tradePrices[0]);
                // Mevcut high24h/low24h değerlerini al
                const currentStats = await tx.tradePair.findUnique({
                    where: { id: data.tradePairId },
                    select: { high24h: true, low24h: true },
                });
                // Yeni high24h: mevcut değerden büyükse veya null ise güncelle
                const newHigh24h = !currentStats?.high24h || maxTradePrice.gt(currentStats.high24h)
                    ? maxTradePrice
                    : currentStats.high24h;
                // Yeni low24h: mevcut değerden küçükse veya null ise güncelle
                const newLow24h = !currentStats?.low24h || minTradePrice.lt(currentStats.low24h)
                    ? minTradePrice
                    : currentStats.low24h;
                await tx.tradePair.update({
                    where: { id: data.tradePairId },
                    data: {
                        lastPrice: lastMatch.price,
                        volume24h: { increment: totalVolume },
                        high24h: newHigh24h,
                        low24h: newLow24h,
                    },
                });
            }
            // Güncel order'ı al
            return await tx.marketOrder.findUnique({ where: { id: order.id } });
        });
        if (!result) {
            throw new error_1.HttpError(500, 'Order creation failed');
        }
        logger_1.default.info('marketOrder.create.success', { orderId: result.id });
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
        const data = market_order_schema_1.cancelMarketOrderCommandSchema.parse(cmd);
        logger_1.default.debug('marketOrder.cancel.start', data);
        const order = await db_1.default.marketOrder.findUnique({
            where: { id: data.orderId },
            include: { tradePair: true },
        });
        if (!order) {
            throw new error_1.HttpError(404, 'Order not found');
        }
        (0, permission_service_1.ensurePermission)('marketplace/OWN_CANCEL_ORDER', {
            allowRoles: ['USER', 'ADMIN'],
            ownerId: order.userId,
        });
        if (order.status === 'FILLED' || order.status === 'CANCELLED') {
            throw new error_1.HttpError(409, `Order is already ${order.status.toLowerCase()}`);
        }
        await db_1.default.$transaction(async (tx) => {
            // Rezervasyonları geri al
            if (order.side === 'BUY' && order.reservedAmount) {
                if (order.tradePair.quoteAsset === 'USD') {
                    // USD rezervasyonunu geri al
                    // ⚠️ FIX: Gerçek kullanılan miktarı trade'lerden hesapla
                    const usedTrades = await tx.marketTrade.aggregate({
                        where: { buyOrderId: order.id },
                        _sum: { totalAmount: true },
                    });
                    const usedAmount = usedTrades._sum.totalAmount ?? new client_1.Prisma.Decimal(0);
                    const remainingReserved = order.reservedAmount.minus(usedAmount);
                    if (remainingReserved.gt(0)) {
                        await (0, wallet_service_1.releaseFunds)(tx, {
                            userId: order.userId,
                            currency: 'USD',
                            amount: remainingReserved,
                        });
                    }
                }
                else {
                    // ITEM quote rezervasyonunu geri al (iptal et)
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
            // SELL: base item reservation'ı iptal et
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
            // Order'ı iptal et
            await tx.marketOrder.update({
                where: { id: order.id },
                data: {
                    status: client_1.MarketOrderStatus.CANCELLED,
                    cancelledAt: new Date(),
                },
            });
        });
        logger_1.default.info('marketOrder.cancel.success', { orderId: order.id });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'MarketOrder');
    }
}
/**
 * Market Buy - En ucuzdan anında al
 * Slippage protection: maxPrice belirtilirse bu fiyatın üstündeki emirler atlanır
 */
async function marketBuy(cmd) {
    const data = market_order_schema_1.marketBuyCommandSchema.parse(cmd);
    // Slippage protection check
    if (data.maxPrice) {
        const quote = await db_1.default.$transaction(async (tx) => {
            return (0, matching_engine_1.calculateQuote)(tx, data.tradePairId, 'BUY', data.quantity);
        });
        // En kötü fiyat kontrolü
        const worstPrice = quote.fills.length > 0
            ? quote.fills[quote.fills.length - 1].price
            : new client_1.Prisma.Decimal(0);
        if (worstPrice.gt(data.maxPrice)) {
            throw new error_1.HttpError(409, `Slippage exceeded: worst price ${worstPrice.toString()} > max ${data.maxPrice.toString()}`, undefined, 'SLIPPAGE_EXCEEDED');
        }
    }
    return createMarketOrder({
        ...data,
        side: 'BUY',
        type: 'MARKET',
    });
}
/**
 * Market Sell - En pahalıdan anında sat
 * Slippage protection: minPrice belirtilirse bu fiyatın altındaki emirler atlanır
 */
async function marketSell(cmd) {
    const data = market_order_schema_1.marketSellCommandSchema.parse(cmd);
    // Slippage protection check
    if (data.minPrice) {
        const quote = await db_1.default.$transaction(async (tx) => {
            return (0, matching_engine_1.calculateQuote)(tx, data.tradePairId, 'SELL', data.quantity);
        });
        // En kötü fiyat kontrolü
        const worstPrice = quote.fills.length > 0
            ? quote.fills[quote.fills.length - 1].price
            : new client_1.Prisma.Decimal(Infinity);
        if (worstPrice.lt(data.minPrice)) {
            throw new error_1.HttpError(409, `Slippage exceeded: worst price ${worstPrice.toString()} < min ${data.minPrice.toString()}`, undefined, 'SLIPPAGE_EXCEEDED');
        }
    }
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
        // Order book aggregation
        const [bids, asks] = await Promise.all([
            db_1.default.marketOrder.groupBy({
                by: ['price'],
                where: {
                    tradePairId,
                    side: 'BUY',
                    status: { in: ['OPEN', 'PARTIAL'] },
                    remainingQty: { gt: 0 },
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
                    status: { in: ['OPEN', 'PARTIAL'] },
                    remainingQty: { gt: 0 },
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
        (0, permission_service_1.ensurePermission)('marketplace/OWN_READ_ORDERS', { allowRoles: ['USER', 'ADMIN'] });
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
        createdAt: order.createdAt,
        filledAt: order.filledAt,
        cancelledAt: order.cancelledAt,
    };
}
//# sourceMappingURL=market.order.service.js.map