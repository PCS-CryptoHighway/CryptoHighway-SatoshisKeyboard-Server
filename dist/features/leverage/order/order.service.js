"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.editOrder = exports.closeOrder = exports.getOrders = exports.createOrder = void 0;
const db_1 = __importDefault(require("../../../core/config/db"));
const logger_1 = __importDefault(require("../../../core/config/logger"));
const validate_1 = require("../../../utils/validate");
const order_schema_1 = require("./order.schema");
const binance_service_1 = require("../binance/binance.service");
const problems_1 = require("../../../utils/problems");
const error_1 = require("../../../core/types/error");
const redis_1 = require("../../../core/config/redis");
const position_service_1 = require("../position/position.service");
const wallet_service_1 = require("../../wallet/wallet.service");
const filter_parser_1 = require("../../../utils/filter-parser");
const order_by_1 = require("../../../utils/order-by");
const cursor_helper_1 = require("../../../utils/cursor-helper");
const order_config_1 = require("./order.config");
const client_1 = require("@prisma/client");
const notification_queue_1 = require("../../notification/notification.queue");
const library_1 = require("@prisma/client/runtime/library");
const user_item_service_1 = require("../../user/item/user.item.service");
const wallet_pool_map_1 = require("../../wallet/wallet.pool-map");
// const getFee = (leverage: number) => {
//   return Math.floor(leverage / 100);
// };
const calculateFee = (leverage) => Math.floor(leverage / 100);
const feeCurrencyForMode = (_mode) => 'GOLD';
const calculateLiquidationPrice = (price, leverage, side) => {
    const lev = new library_1.Decimal(leverage);
    const one = new library_1.Decimal(1);
    if (side === 'LONG') {
        return price.mul(one.sub(one.div(lev)));
    }
    else {
        return price.mul(one.add(one.div(lev)));
    }
};
const createOrder = async (data) => {
    try {
        const cmd = (0, validate_1.validate)(order_schema_1.createOrderCommandSchema, data);
        const orderPool = (0, wallet_pool_map_1.getPoolByOrderSource)(cmd.source ?? client_1.OrderSource.MARKETPLACE);
        logger_1.default.debug('createOrder.start', { data });
        const { order, position } = await db_1.default.$transaction(async (tx) => {
            const fee = calculateFee(cmd.leverage);
            const feeCurrency = feeCurrencyForMode(cmd.mode);
            await (0, wallet_service_1.reserveFunds)(tx, {
                userId: cmd.userId,
                amount: cmd.marginUsd,
                pool: orderPool,
            });
            if (fee > 0) {
                await (0, user_item_service_1.consumeUserItemByCode)(tx, cmd.userId, feeCurrency, fee);
            }
            const filledPrice = cmd.type === 'MARKET' ? await (0, binance_service_1.getCurrentPrice)(cmd.symbol) : null;
            const liqBasePrice = filledPrice ?? cmd.price;
            const liquidationPrice = calculateLiquidationPrice(liqBasePrice, cmd.leverage, cmd.side);
            const order = await tx.order.create({
                data: {
                    ...cmd,
                    source: cmd.source ?? client_1.OrderSource.MARKETPLACE,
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
                    entryPrice: filledPrice.toString(),
                    userId: cmd.userId,
                    source: cmd.source ?? client_1.OrderSource.MARKETPLACE,
                };
                const position = await (0, position_service_1.createPosition)(posPayload, tx);
                return { order, position };
            }
            return { order };
        });
        redis_1.publisher
            .publish('orders:change', JSON.stringify({
            version: 'v1',
            type: 'CREATED',
            payload: order,
            meta: {
                ts: Date.now().toString(),
                source: 'service',
            },
        }))
            .catch(error => {
            logger_1.default.error('CRITICAL: Failed to publish order created event', { error });
        });
        if (position) {
            redis_1.publisher
                .publish('positions:change', JSON.stringify({
                version: 'v1',
                type: 'CREATED',
                payload: position,
                meta: {
                    ts: Date.now().toString(),
                    source: 'service',
                },
            }))
                .catch(error => {
                logger_1.default.error('CRITICAL: Failed to publish position created event', { error });
            });
            void (0, notification_queue_1.sendNotificationEvent)({
                userId: position.userId,
                topic: client_1.NotificationTopic.TRADE,
                templateKey: 'trade_position_opened',
                data: {
                    symbol: position.symbol,
                    side: position.side,
                    leverage: String(position.leverage),
                },
            });
        }
        logger_1.default.info('createOrder.success', { orderId: order.id });
        return order;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Order');
    }
};
exports.createOrder = createOrder;
const getOrders = async (req, userId) => {
    try {
        const { search, query, cursor, limit, sort } = req.query;
        logger_1.default.debug('getOrders.start', { search, query, cursor, limit, sort, userId });
        const baseWhere = (0, filter_parser_1.buildWhere)({
            search,
            query,
            searchFields: ['symbol'],
        });
        const orderByRaw = (0, order_by_1.buildOrderBy)(sort, order_config_1.ORDER_SORT_CFG, order_config_1.ORDER_CURSOR_DEFAULTS);
        const where = {
            ...baseWhere,
            userId,
        };
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const orders = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: db_1.default.order.findMany,
            sortCfg: order_config_1.ORDER_SORT_CFG,
            cursorDefaults: order_config_1.ORDER_CURSOR_DEFAULTS,
            where,
            orderByRaw,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
        });
        logger_1.default.info('getOrders.success', {
            count: orders.data.length,
            nextCursor: orders.cursor,
        });
        return orders;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Order');
    }
};
exports.getOrders = getOrders;
const closeOrder = async (orderId, userId) => {
    try {
        logger_1.default.debug('closeOrder.start', { orderId, userId });
        const updated = await db_1.default.$transaction(async (tx) => {
            const updatedOrder = await tx.order.updateManyAndReturn({
                where: { id: orderId, userId, status: client_1.OrderStatus.PENDING },
                data: { status: client_1.OrderStatus.CANCELED, canceledAt: new Date() },
            });
            if (updatedOrder.length === 0) {
                throw new error_1.HttpError(409, 'Order not found or already closed', undefined, 'ORDER_NOT_FOUND_OR_ALREADY_CLOSED');
            }
            const order = updatedOrder[0];
            if (order.fee > 0) {
                const feeCurrency = feeCurrencyForMode(order.mode);
                await (0, user_item_service_1.addUserItemByCode)(tx, userId, feeCurrency, order.fee);
            }
            await (0, wallet_service_1.releaseFunds)(tx, {
                userId,
                amount: order.marginUsd,
                pool: (0, wallet_pool_map_1.getPoolByOrderSource)(order.source),
            });
            return order;
        });
        redis_1.publisher
            .publish('orders:change', JSON.stringify({
            version: 'v1',
            type: 'CANCELED',
            payload: updated,
            meta: {
                ts: Date.now().toString(),
                source: 'service',
            },
        }))
            .catch(error => {
            logger_1.default.error('CRITICAL: Failed to publish order canceled event', { error });
        });
        logger_1.default.info('closeOrder.success', { orderId });
        return { id: orderId, status: client_1.OrderStatus.CANCELED };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Order');
    }
};
exports.closeOrder = closeOrder;
const editOrder = async (orderId, userId, data) => {
    try {
        logger_1.default.debug('editOrder.start', { orderId, userId, data });
        const cmd = (0, validate_1.validate)(order_schema_1.editOrderCommandSchema, data);
        const order = await db_1.default.$transaction(async (tx) => {
            const current = await tx.order.findFirst({
                where: { id: orderId, userId, status: client_1.OrderStatus.PENDING },
            });
            if (!current || current.price === null) {
                throw new error_1.HttpError(409, 'Order not found or already edited', undefined, 'ORDER_NOT_FOUND_OR_NO_LONGER_PENDING');
            }
            validateTPSL(cmd.takeProfitPrice, cmd.stopLossPrice, current.price, current.side);
            const updated = await tx.order.updateManyAndReturn({
                where: { id: orderId, userId, status: client_1.OrderStatus.PENDING },
                data: {
                    ...cmd,
                },
            });
            if (updated.length === 0) {
                throw new error_1.HttpError(409, 'Order not found', undefined, 'ORDER_NO_LONGER_PENDING');
            }
            return updated[0];
        });
        redis_1.publisher
            .publish('orders:change', JSON.stringify({
            version: 'v1',
            type: 'UPDATED',
            payload: order,
            meta: {
                ts: Date.now().toString(),
                source: 'service',
            },
        }))
            .catch(error => {
            logger_1.default.error('CRITICAL: Failed to publish order updated event', { error });
        });
        logger_1.default.info('editOrder.success', { orderId });
        return { orderId, takeProfitPrice: order.takeProfitPrice, stopLossPrice: order.stopLossPrice };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Order');
    }
};
exports.editOrder = editOrder;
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
//# sourceMappingURL=order.service.js.map