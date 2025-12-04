"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.editOrderHandler = exports.closeOrderHandler = exports.getOrdersHandler = exports.createOrderHandler = void 0;
const error_1 = require("../../../core/types/error");
const order_schema_1 = require("./order.schema");
const client_1 = require("@prisma/client");
const order_service_1 = require("./order.service");
const schema_1 = require("../../../core/types/schema");
const createOrderHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId) {
            throw new error_1.HttpError(403, 'Unauthorized request', undefined, error_1.ErrorCode.INVALID_CREDENTIAL);
        }
        const { symbol, side, type, mode, price, marginUsd, leverage } = order_schema_1.createOrderRequestSchema.parse({
            body: req.body,
        }).body;
        const command = {
            symbol,
            side,
            type,
            mode,
            price,
            marginUsd,
            leverage,
            userId,
            source: client_1.OrderSource.MARKETPLACE,
        };
        const result = await (0, order_service_1.createOrder)(command);
        res.status(201).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.createOrderHandler = createOrderHandler;
const getOrdersHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId) {
            throw new error_1.HttpError(403, 'Unauthorized request', undefined, error_1.ErrorCode.INVALID_CREDENTIAL);
        }
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const orders = await (0, order_service_1.getOrders)(query, userId);
        res.status(200).json(orders);
    }
    catch (error) {
        next(error);
    }
};
exports.getOrdersHandler = getOrdersHandler;
const closeOrderHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId) {
            throw new error_1.HttpError(403, 'Unauthorized request', undefined, error_1.ErrorCode.INVALID_CREDENTIAL);
        }
        const { id: orderId } = req.params;
        const result = await (0, order_service_1.closeOrder)(orderId, userId);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.closeOrderHandler = closeOrderHandler;
const editOrderHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId) {
            throw new error_1.HttpError(403, 'Unauthorized request', undefined, error_1.ErrorCode.INVALID_CREDENTIAL);
        }
        const { id: orderId } = req.params;
        const { takeProfitPrice, stopLossPrice } = req.body;
        const result = await (0, order_service_1.editOrder)(orderId, userId, {
            takeProfitPrice,
            stopLossPrice,
        });
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.editOrderHandler = editOrderHandler;
//# sourceMappingURL=order.controller.js.map