"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listUserOrdersHandler = exports.getMarketSnapshotHandler = exports.getMarketQuoteHandler = exports.marketSellHandler = exports.marketBuyHandler = exports.cancelMarketOrderHandler = exports.createMarketOrderHandler = void 0;
const market_order_service_1 = require("./market.order.service");
const error_1 = require("../../../core/types/error");
const schema_1 = require("../../../core/types/schema");
const createMarketOrderHandler = async (req, res, next) => {
    try {
        const user = req.user?.uid;
        if (!user)
            throw new error_1.HttpError(401, 'unauthorized request');
        const { tradePairId, side, type, price, quantity, expiresAt } = req.body;
        const result = await (0, market_order_service_1.createMarketOrder)({
            userId: user,
            tradePairId,
            side,
            type,
            price,
            quantity,
            expiresAt,
        });
        res.status(201).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.createMarketOrderHandler = createMarketOrderHandler;
const cancelMarketOrderHandler = async (req, res, next) => {
    try {
        const user = req.user?.uid;
        if (!user)
            throw new error_1.HttpError(401, 'unauthorized request');
        const { id } = req.params;
        await (0, market_order_service_1.cancelMarketOrder)({ orderId: id, userId: user });
        res.status(204).send();
    }
    catch (error) {
        next(error);
    }
};
exports.cancelMarketOrderHandler = cancelMarketOrderHandler;
const marketBuyHandler = async (req, res, next) => {
    try {
        const user = req.user?.uid;
        if (!user)
            throw new error_1.HttpError(401, 'unauthorized request');
        const { tradePairId, quantity, maxPrice } = req.body;
        const result = await (0, market_order_service_1.marketBuy)({
            userId: user,
            tradePairId,
            quantity,
            maxPrice,
        });
        res.status(201).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.marketBuyHandler = marketBuyHandler;
const marketSellHandler = async (req, res, next) => {
    try {
        const user = req.user?.uid;
        if (!user)
            throw new error_1.HttpError(401, 'unauthorized request');
        const { tradePairId, quantity, minPrice } = req.body;
        const result = await (0, market_order_service_1.marketSell)({
            userId: user,
            tradePairId,
            quantity,
            minPrice,
        });
        res.status(201).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.marketSellHandler = marketSellHandler;
const getMarketQuoteHandler = async (req, res, next) => {
    try {
        const user = req.user?.uid;
        if (!user)
            throw new error_1.HttpError(401, 'unauthorized request');
        const { tradePairId, side, quantity } = req.query;
        const result = await (0, market_order_service_1.getMarketQuote)(tradePairId, side, Number(quantity));
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.getMarketQuoteHandler = getMarketQuoteHandler;
const getMarketSnapshotHandler = async (req, res, next) => {
    try {
        const { id } = req.params;
        const result = await (0, market_order_service_1.getMarketSnapshot)(id);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.getMarketSnapshotHandler = getMarketSnapshotHandler;
const listUserOrdersHandler = async (req, res, next) => {
    try {
        const user = req.user?.uid;
        if (!user)
            throw new error_1.HttpError(401, 'unauthorized request');
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, market_order_service_1.listUserOrders)(query, user);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.listUserOrdersHandler = listUserOrdersHandler;
//# sourceMappingURL=market.order.controller.js.map