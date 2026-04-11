"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getOHLCDataHandler = exports.listUserTradesHandler = exports.listMarketTradesHandler = void 0;
const market_trade_service_1 = require("./market.trade.service");
const error_1 = require("../../../core/types/error");
const schema_1 = require("../../../core/types/schema");
const listMarketTradesHandler = async (req, res, next) => {
    try {
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const techNetworkId = req.query.techNetworkId;
        const result = await (0, market_trade_service_1.listMarketTrades)(query, techNetworkId);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.listMarketTradesHandler = listMarketTradesHandler;
const listUserTradesHandler = async (req, res, next) => {
    try {
        const user = req.user?.uid;
        if (!user)
            throw new error_1.HttpError(401, 'unauthorized request');
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, market_trade_service_1.listUserTrades)(query, user);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.listUserTradesHandler = listUserTradesHandler;
const getOHLCDataHandler = async (req, res, next) => {
    try {
        const { id } = req.params;
        const interval = req.query.interval ?? '1h';
        const limit = Number(req.query.limit ?? 100);
        const result = await (0, market_trade_service_1.getOHLCData)(id, interval, limit);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.getOHLCDataHandler = getOHLCDataHandler;
//# sourceMappingURL=market.trade.controller.js.map