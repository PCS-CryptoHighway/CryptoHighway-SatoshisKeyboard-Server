"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.closeAllPositions = exports.getPositions = exports.addOrder = exports.closePosition = exports.previewHarvestOpenProfits = exports.harvestOpenProfits = exports.createPositionWithEvent = exports.createPosition = void 0;
exports.getPositionsWithPnl = getPositionsWithPnl;
const leaderboard_queue_1 = require("./../../leaderboard/leaderboard.queue");
const error_1 = require("../../../core/types/error");
const problems_1 = require("../../../utils/problems");
const position_schema_1 = require("./position.schema");
const db_1 = __importDefault(require("../../../core/config/db"));
const validate_1 = require("../../../utils/validate");
const wallet_service_1 = require("../../wallet/wallet.service");
const logger_1 = __importDefault(require("../../../core/config/logger"));
const redis_1 = require("../../../core/config/redis");
const library_1 = require("@prisma/client/runtime/library");
const order_by_1 = require("../../../utils/order-by");
const filter_parser_1 = require("../../../utils/filter-parser");
const cursor_helper_1 = require("../../../utils/cursor-helper");
const position_config_1 = require("./position.config");
const client_1 = require("@prisma/client");
const pnl_1 = require("../../../utils/pnl");
const binance_service_1 = require("../binance/binance.service");
const notification_queue_1 = require("../../notification/notification.queue");
const user_item_service_1 = require("../../user/item/user.item.service");
const wallet_pool_map_1 = require("../../wallet/wallet.pool-map");
const feeCurrencyForMode = (_mode) => 'GOLD';
const calculateFee = (leverage) => Math.floor(leverage / 100);
const calculateLiquidationPrice = (entryPrice, leverage, side) => {
    const ep = new library_1.Decimal(entryPrice);
    const lev = new library_1.Decimal(leverage);
    const one = new library_1.Decimal(1);
    if (side === 'LONG') {
        return ep.mul(one.sub(one.div(lev)));
    }
    else {
        return ep.mul(one.add(one.div(lev)));
    }
};
const createPosition = async (data, tx) => {
    try {
        const parsed = (0, validate_1.validate)(position_schema_1.createPositionCommandSchema, data);
        const positionPool = (0, wallet_pool_map_1.getPoolByOrderSource)(parsed.source);
        logger_1.default.debug('createPosition.start', { data });
        await (0, wallet_service_1.withDrawFunds)(tx, {
            userId: parsed.userId,
            amount: parsed.marginUsd,
            source: 'RESERVED',
            pool: positionPool,
        });
        const liquidationPrice = calculateLiquidationPrice(parsed.entryPrice, parsed.leverage, parsed.side);
        const position = await tx.position.create({
            data: {
                ...parsed,
                liquidationPrice,
            },
        });
        logger_1.default.info('position.created.success', { positionId: position.id });
        return position;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Position');
    }
};
exports.createPosition = createPosition;
const createPositionWithEvent = async (data) => {
    try {
        const position = await db_1.default.$transaction(tx => (0, exports.createPosition)(data, tx));
        redis_1.publisher
            .publish('positions:change', JSON.stringify({
            version: 'v1',
            type: 'CREATED',
            payload: position,
            meta: {
                ts: new Date().toISOString(),
                source: 'service',
            },
        }))
            .catch(error => {
            logger_1.default.error('CRITICAL: Failed to publish position created event', { error });
        });
        return position;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Position');
    }
};
exports.createPositionWithEvent = createPositionWithEvent;
const harvestOpenProfits = async (userId) => {
    try {
        logger_1.default.debug('harvestOpenProfits.start', { userId });
        const candidates = await db_1.default.position.findMany({
            where: {
                userId,
                status: client_1.PositionStatus.OPEN,
                actioned: false,
            },
        });
        if (!candidates.length)
            return { harvested: 0, totalUsd: new library_1.Decimal(0) };
        const symbols = Array.from(new Set(candidates.map(p => p.symbol)));
        const priceMap = new Map();
        await Promise.all(symbols.map(async (symbol) => {
            try {
                const price = await (0, binance_service_1.getCurrentPrice)(symbol);
                priceMap.set(symbol, price);
            }
            catch (error) {
                logger_1.default.error('harvestOpenProfits.price_fetch_failed', { symbol, error });
            }
        }));
        const profitable = candidates
            .map(p => {
            const price = priceMap.get(p.symbol);
            if (!price)
                return null;
            const pnl = (0, pnl_1.calculatePnL)(p, price);
            if (pnl.lte(0))
                return null;
            const fee = calculateFee(p.leverage);
            const feeCurrency = feeCurrencyForMode(p.mode);
            return { position: p, pnl, fee, feeCurrency };
        })
            .filter((x) => x !== null);
        if (!profitable.length)
            return { harvested: 0, totalUsd: new library_1.Decimal(0) };
        const totalUsd = profitable.reduce((acc, curr) => acc.plus(curr.pnl), new library_1.Decimal(0));
        await db_1.default.$transaction(async (tx) => {
            for (const item of profitable) {
                const { position: p, pnl, fee, feeCurrency } = item;
                if (fee > 0) {
                    await (0, user_item_service_1.consumeUserItemByCode)(tx, userId, feeCurrency, fee);
                }
                await (0, wallet_service_1.depositFunds)(tx, {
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
        logger_1.default.info('harvestOpenProfits.success', {
            userId,
            harvested: profitable.length,
            totalUsd: totalUsd.toString(),
        });
        return { harvested: profitable.length, totalUsd: totalUsd.toFixed(0, library_1.Decimal.ROUND_DOWN) };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'HarvestProfits');
    }
};
exports.harvestOpenProfits = harvestOpenProfits;
/**
 * Preview harvest: returns per-currency fee totals and profit sum without mutating state.
 */
const previewHarvestOpenProfits = async (userId) => {
    try {
        logger_1.default.debug('harvestOpenProfits.preview.start', { userId });
        const candidates = await db_1.default.position.findMany({
            where: {
                userId,
                status: client_1.PositionStatus.OPEN,
                actioned: false,
            },
        });
        if (!candidates.length) {
            return {
                harvested: 0,
                totalProfitUsd: new library_1.Decimal(0),
                fee: { GOLD: 0 },
            };
        }
        const symbols = Array.from(new Set(candidates.map(p => p.symbol)));
        const priceMap = new Map();
        await Promise.all(symbols.map(async (symbol) => {
            try {
                const price = await (0, binance_service_1.getCurrentPrice)(symbol);
                priceMap.set(symbol, price);
            }
            catch (error) {
                logger_1.default.error('harvestOpenProfits.preview.price_fetch_failed', { symbol, error });
            }
        }));
        let totalProfitUsd = new library_1.Decimal(0);
        const fee = { GOLD: 0 };
        let count = 0;
        for (const p of candidates) {
            const price = priceMap.get(p.symbol);
            if (!price)
                continue;
            const pnl = (0, pnl_1.calculatePnL)(p, price);
            if (pnl.lte(0))
                continue;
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
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'HarvestProfitsPreview');
    }
};
exports.previewHarvestOpenProfits = previewHarvestOpenProfits;
const closePosition = async (data) => {
    try {
        const parsed = (0, validate_1.validate)(position_schema_1.closePositionCommandSchema, data);
        const { positionId, closePrice, closeReason, userId } = parsed;
        let currentPrice = closePrice;
        logger_1.default.debug('closePosition.start', { data });
        const position = await db_1.default.$transaction(async (tx) => {
            const currentPos = await tx.position.findFirst({
                where: { id: positionId, userId, status: client_1.PositionStatus.OPEN },
            });
            if (!currentPos) {
                logger_1.default.warn('closePosition.warning.position_not_found', { positionId });
                return null;
            }
            if (!currentPrice) {
                currentPrice = await (0, binance_service_1.getCurrentPrice)(currentPos.symbol);
                logger_1.default.debug('closePosition.info.current_price_fetched', { positionId, currentPrice });
            }
            let finalPnl = (0, pnl_1.calculatePnL)(currentPos, currentPrice);
            if (closeReason === client_1.PositionCloseReason.LIQUIDATION) {
                finalPnl = library_1.Decimal.max(finalPnl, currentPos.marginUsd.negated());
            }
            const refund = library_1.Decimal.max(new library_1.Decimal(0), currentPos.marginUsd.plus(finalPnl));
            if (refund.gt(0)) {
                await (0, wallet_service_1.depositFunds)(tx, {
                    userId,
                    amount: refund,
                    source: 'BALANCE',
                    pool: (0, wallet_pool_map_1.getPoolByOrderSource)(currentPos.source),
                });
            }
            const updatedCount = await tx.position.updateMany({
                where: { id: positionId, userId, status: client_1.PositionStatus.OPEN },
                data: {
                    status: client_1.PositionStatus.CLOSED,
                    closePrice: currentPrice,
                    pnlUsd: finalPnl,
                    closedAt: new Date(),
                    closeReason,
                },
            });
            if (updatedCount.count === 0) {
                throw new error_1.HttpError(409, 'Position state changed; cannot close', undefined, 'POSITION_STATE_CHANGED');
            }
            return tx.position.findUnique({ where: { id: positionId } });
        });
        if (position) {
            logger_1.default.info('closePosition.success', { positionId: position.id });
            redis_1.publisher
                .publish('positions:change', JSON.stringify({
                version: 'v1',
                type: 'CLOSED',
                payload: position,
                meta: {
                    ts: new Date().toISOString(),
                    source: 'service',
                },
            }))
                .catch(error => {
                logger_1.default.error('CRITICAL: Failed to publish position closed event', { error });
            });
            if (position.mode === client_1.PositionMode.MARKET && position.marginUsd.gt(0)) {
                const pnlPercent = position.pnlUsd.div(position.marginUsd).mul(100);
                await leaderboard_queue_1.leaderboardQueue.add('entry', {
                    kind: 'MARKET',
                    userId: position.userId,
                    positionId: position.id,
                    closedAt: position.closedAt.toISOString(),
                    pnlPercent: Number(pnlPercent.toString()),
                });
            }
            if (closeReason === client_1.PositionCloseReason.MANUAL) {
                void (0, notification_queue_1.sendNotificationEvent)({
                    userId: position.userId,
                    topic: client_1.NotificationTopic.TRADE,
                    templateKey: 'trade_position_closed',
                    data: {
                        symbol: position.symbol,
                        price: currentPrice.toFixed(2),
                    },
                });
            }
        }
        return position;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Position');
    }
};
exports.closePosition = closePosition;
const addOrder = async (positionId, userId, data) => {
    try {
        const parsed = (0, validate_1.validate)(position_schema_1.addOrderCommandSchema, data);
        logger_1.default.debug('addOrder.start', { data });
        const position = await db_1.default.$transaction(async (tx) => {
            const current = await tx.position.findFirst({
                where: { id: positionId, userId, status: client_1.PositionStatus.OPEN },
            });
            if (!current) {
                throw new error_1.HttpError(404, 'Position not found', undefined, 'POSITION_NOT_FOUND');
            }
            validateTPSL(parsed.takeProfitPrice, parsed.stopLossPrice, current.entryPrice, current.side);
            const updated = await tx.position.updateManyAndReturn({
                where: { id: positionId, userId, status: client_1.PositionStatus.OPEN },
                data: {
                    ...parsed,
                },
            });
            if (updated.length === 0) {
                throw new error_1.HttpError(409, 'Position state changed; cannot add order', undefined, 'POSITION_STATE_CHANGED');
            }
            return updated[0];
        });
        redis_1.publisher
            .publish('positions:change', JSON.stringify({
            version: 'v1',
            type: 'UPDATED',
            payload: position,
            meta: {
                ts: new Date().toISOString(),
                source: 'service',
            },
        }))
            .catch(error => {
            logger_1.default.error('CRITICAL: Failed to publish position updated event', { error });
        });
        logger_1.default.info('addOrder.success', { positionId: position.id });
        return {
            positionId: position.id,
            stopLossPrice: position.stopLossPrice,
            takeProfitPrice: position.takeProfitPrice,
        };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Position');
    }
};
exports.addOrder = addOrder;
const getPositions = async (req, userId) => {
    try {
        const { search, query, cursor, limit, sort } = req.query;
        logger_1.default.debug('getPositions.start', { search, query, cursor, limit, sort, userId });
        const baseWhere = (0, filter_parser_1.buildWhere)({
            search,
            query,
            searchFields: ['symbol'],
        });
        const orderByRaw = (0, order_by_1.buildOrderBy)(sort, position_config_1.POSITION_SORT_CFG, position_config_1.POSITION_CURSOR_DEFAULTS);
        const where = {
            ...baseWhere,
            userId,
            // Default to OPEN positions unless the caller explicitly filters by status.
            ...(baseWhere?.status ? {} : { status: client_1.PositionStatus.OPEN }),
        };
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const [positions, totalCount] = await Promise.all([
            (0, cursor_helper_1.listWithCursorKeyset)({
                prismaFindMany: db_1.default.position.findMany,
                sortCfg: position_config_1.POSITION_SORT_CFG,
                cursorDefaults: position_config_1.POSITION_CURSOR_DEFAULTS,
                where,
                orderByRaw,
                cursor: cursor ? String(cursor) : undefined,
                limit: take,
            }),
            db_1.default.position.count({ where }),
        ]);
        logger_1.default.info('getPositions.success', {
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
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Position');
    }
};
exports.getPositions = getPositions;
async function getPositionsWithPnl(positions) {
    if (!positions.length)
        return positions;
    const openPositions = positions.filter(p => p.status === client_1.PositionStatus.OPEN);
    const symbols = Array.from(new Set(openPositions.map(p => p.symbol)));
    const priceMap = new Map();
    await Promise.all(symbols.map(async (symbol) => {
        try {
            const price = await (0, binance_service_1.getCurrentPrice)(symbol);
            priceMap.set(symbol, price);
        }
        catch {
            priceMap.set(symbol, new library_1.Decimal(0));
        }
    }));
    return positions.map(p => {
        if (p.status !== client_1.PositionStatus.OPEN)
            return p;
        const currentPrice = priceMap.get(p.symbol);
        if (!currentPrice)
            return p;
        const pnl = (0, pnl_1.calculatePnL)(p, currentPrice).toDP(2);
        return { ...p, pnlUsd: pnl };
    });
}
const validateTPSL = (tp, sl, price, side) => {
    if (side === 'LONG') {
        if (tp && tp.lte(price)) {
            throw new error_1.HttpError(400, 'TP must be above current price', undefined, 'TP_BELOW_FOR_LONG');
        }
        if (sl && sl.gte(price)) {
            throw new error_1.HttpError(400, 'SL must be below current price', undefined, 'SL_ABOVE_FOR_LONG');
        }
    }
    else if (side === 'SHORT') {
        if (tp && tp.gte(price)) {
            throw new error_1.HttpError(400, 'TP must be below current price', undefined, 'TP_ABOVE_FOR_SHORT');
        }
        if (sl && sl.lte(price)) {
            throw new error_1.HttpError(400, 'SL must be above current price', undefined, 'SL_BELOW_FOR_SHORT');
        }
    }
    return true;
};
const closeAllPositions = async (userId, side, source) => {
    try {
        const positions = await db_1.default.position.findMany({
            where: {
                userId,
                status: client_1.PositionStatus.OPEN,
                ...(side && { side }),
                ...(source && { source }),
            },
        });
        if (!positions.length)
            return [];
        const reason = side ? `CLOSE_ALL_${side}` : 'CLOSE_ALL';
        return await processBulkClose(userId, positions, reason);
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Position');
    }
};
exports.closeAllPositions = closeAllPositions;
const processBulkClose = async (userId, positions, reasonCode) => {
    const symbols = Array.from(new Set(positions.map(p => p.symbol)));
    const priceMap = new Map();
    await Promise.all(symbols.map(async (symbol) => {
        try {
            const price = await (0, binance_service_1.getCurrentPrice)(symbol);
            priceMap.set(symbol, price);
        }
        catch (error) {
            logger_1.default.error(`Bulk close price fetch failed for ${symbol}`, { error });
        }
    }));
    const calculatedPositions = positions
        .map(p => {
        const currentPrice = priceMap.get(p.symbol);
        if (!currentPrice)
            return null;
        const finalPnl = (0, pnl_1.calculatePnL)(p, currentPrice);
        const refund = library_1.Decimal.max(new library_1.Decimal(0), p.marginUsd.plus(finalPnl));
        return {
            original: p,
            updates: {
                status: client_1.PositionStatus.CLOSED,
                closePrice: currentPrice,
                pnlUsd: finalPnl,
                closedAt: new Date(),
                closeReason: client_1.PositionCloseReason.MANUAL,
            },
            refundAmount: refund,
        };
    })
        .filter((item) => item !== null);
    if (calculatedPositions.length === 0)
        return [];
    await db_1.default.$transaction(async (tx) => {
        const refundByPool = new Map();
        for (const item of calculatedPositions) {
            if (item.refundAmount.lte(0))
                continue;
            const pool = (0, wallet_pool_map_1.getPoolByOrderSource)(item.original.source);
            const current = refundByPool.get(pool) ?? new library_1.Decimal(0);
            refundByPool.set(pool, current.plus(item.refundAmount));
        }
        for (const [pool, amount] of refundByPool.entries()) {
            await (0, wallet_service_1.depositFunds)(tx, {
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
    const redisPromises = [];
    const leaderboardJobs = [];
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
        redisPromises.push(redis_1.publisher.publish('positions:change', redisPayload));
        if (finalPosition.mode === client_1.PositionMode.MARKET && finalPosition.marginUsd.gt(0)) {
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
    Promise.all(redisPromises).catch(err => logger_1.default.error('Bulk close redis publish error', { err }));
    const notificationPayloads = calculatedPositions.map(item => ({
        userId: item.original.userId,
        topic: client_1.NotificationTopic.TRADE,
        templateKey: 'trade_position_closed',
        data: {
            symbol: item.original.symbol,
            price: item.updates.closePrice.toFixed(2),
        },
    }));
    void (0, notification_queue_1.sendNotificationEventBulk)(notificationPayloads);
    if (leaderboardJobs.length > 0) {
        leaderboard_queue_1.leaderboardQueue
            .addBulk(leaderboardJobs)
            .catch(err => logger_1.default.error('Bulk leaderboard add error', { err }));
    }
    logger_1.default.info('bulkClose.success', {
        userId,
        count: calculatedPositions.length,
        reason: reasonCode,
    });
    return calculatedPositions.map(c => ({ ...c.original, ...c.updates }));
};
//# sourceMappingURL=position.service.js.map