"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.listMarketTrades = listMarketTrades;
exports.listUserTrades = listUserTrades;
exports.getOHLCData = getOHLCData;
const db_1 = __importDefault(require("../../../core/config/db"));
const logger_1 = __importDefault(require("../../../core/config/logger"));
const error_1 = require("../../../core/types/error");
const problems_1 = require("../../../utils/problems");
const order_by_1 = require("../../../utils/order-by");
const cursor_helper_1 = require("../../../utils/cursor-helper");
const market_trade_config_1 = require("./market.trade.config");
/**
 * Trade history listeler (chart data için)
 */
async function listMarketTrades(req, tradePairId) {
    const { sort, cursor, limit } = req.query;
    try {
        logger_1.default.debug('marketTrade.list.start', { tradePairId, cursor, limit, sort });
        const where = tradePairId ? { tradePairId } : {};
        const orderByRaw = (0, order_by_1.buildOrderBy)(sort, market_trade_config_1.MARKET_TRADE_SORT_CFG, market_trade_config_1.MARKET_TRADE_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 50), 200));
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: args => db_1.default.marketTrade.findMany({
                ...args,
                include: { tradePair: { include: { baseItem: true } } },
            }),
            sortCfg: market_trade_config_1.MARKET_TRADE_SORT_CFG,
            cursorDefaults: market_trade_config_1.MARKET_TRADE_CURSOR_DEFAULTS,
            where,
            orderByRaw,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
            mapRow: trade => ({
                id: trade.id,
                tradePairId: trade.tradePairId,
                buyerId: trade.buyerId,
                sellerId: trade.sellerId,
                price: trade.price.toString(),
                quantity: trade.quantity,
                totalAmount: trade.totalAmount.toString(),
                executedAt: trade.executedAt,
                baseItemName: trade.tradePair.baseItem.name,
                baseItemImageUrl: trade.tradePair.baseItem.imageUrl,
            }),
        });
        logger_1.default.info('marketTrade.list.success', { count: result.data.length });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'MarketTrade');
    }
}
/**
 * Kullanıcının kendi trade geçmişi
 */
async function listUserTrades(req, userId) {
    const { sort, cursor, limit } = req.query;
    try {
        logger_1.default.debug('marketTrade.listUser.start', { userId, cursor, limit, sort });
        const where = {
            OR: [{ buyerId: userId }, { sellerId: userId }],
        };
        const orderByRaw = (0, order_by_1.buildOrderBy)(sort, market_trade_config_1.MARKET_TRADE_SORT_CFG, market_trade_config_1.MARKET_TRADE_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 50), 200));
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: args => db_1.default.marketTrade.findMany({
                ...args,
                include: { tradePair: { include: { baseItem: true, quoteItem: true } } },
            }),
            sortCfg: market_trade_config_1.MARKET_TRADE_SORT_CFG,
            cursorDefaults: market_trade_config_1.MARKET_TRADE_CURSOR_DEFAULTS,
            where,
            orderByRaw,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
            mapRow: trade => ({
                id: trade.id,
                price: trade.price.toString(),
                quantity: trade.quantity,
                totalAmount: trade.totalAmount.toString(),
                executedAt: trade.executedAt,
                baseItemName: trade.tradePair.baseItem.name,
                baseItemImageUrl: trade.tradePair.baseItem.imageUrl,
                quoteItemName: trade.tradePair.quoteItem?.name ?? 'USD',
                quoteItemImageUrl: trade.tradePair.quoteItem?.imageUrl ??
                    'https://firebasestorage.googleapis.com/v0/b/cyriptohighway.firebasestorage.app/o/items%2Fdollar.png?alt=media',
                role: trade.buyerId === userId ? 'buyer' : 'seller',
            }),
        });
        logger_1.default.info('marketTrade.listUser.success', { count: result.data.length });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'MarketTrade');
    }
}
/**
 * OHLC data for charts (TradingView format)
 */
async function getOHLCData(tradePairId, interval = '1h', limit = 100) {
    try {
        logger_1.default.debug('marketTrade.ohlc.start', { tradePairId, interval, limit });
        // Interval to milliseconds
        const intervalMs = {
            '1m': 60 * 1000,
            '5m': 5 * 60 * 1000,
            '15m': 15 * 60 * 1000,
            '1h': 60 * 60 * 1000,
            '4h': 4 * 60 * 60 * 1000,
            '1d': 24 * 60 * 60 * 1000,
        };
        const ms = intervalMs[interval] ?? intervalMs['1h'];
        const since = new Date(Date.now() - ms * limit);
        const trades = await db_1.default.marketTrade.findMany({
            where: {
                tradePairId,
                executedAt: { gte: since },
            },
            orderBy: { executedAt: 'asc' },
            select: {
                price: true,
                quantity: true,
                executedAt: true,
            },
        });
        // Group trades into candles
        const candles = new Map();
        for (const trade of trades) {
            const bucket = Math.floor(trade.executedAt.getTime() / ms) * ms;
            if (!candles.has(bucket)) {
                candles.set(bucket, {
                    open: trade.price,
                    high: trade.price,
                    low: trade.price,
                    close: trade.price,
                    volume: trade.quantity,
                });
            }
            else {
                const candle = candles.get(bucket);
                if (trade.price.gt(candle.high))
                    candle.high = trade.price;
                if (trade.price.lt(candle.low))
                    candle.low = trade.price;
                candle.close = trade.price;
                candle.volume += trade.quantity;
            }
        }
        const data = Array.from(candles.entries())
            .sort((a, b) => a[0] - b[0])
            .map(([time, candle]) => ({
            time,
            open: candle.open.toString(),
            high: candle.high.toString(),
            low: candle.low.toString(),
            close: candle.close.toString(),
            volume: candle.volume,
        }));
        logger_1.default.info('marketTrade.ohlc.success', { tradePairId, candleCount: data.length });
        return { data };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'MarketTrade');
    }
}
//# sourceMappingURL=market.trade.service.js.map