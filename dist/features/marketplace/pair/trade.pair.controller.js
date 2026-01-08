"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listTradeableItemsHandler = exports.listPairsForItemHandler = exports.createTradePairHandler = exports.getTradePairHandler = exports.listTradePairsHandler = void 0;
const trade_pair_service_1 = require("./trade.pair.service");
const listTradePairsHandler = async (req, res, next) => {
    try {
        const result = await (0, trade_pair_service_1.listTradePairs)();
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.listTradePairsHandler = listTradePairsHandler;
const getTradePairHandler = async (req, res, next) => {
    try {
        const { id } = req.params;
        const result = await (0, trade_pair_service_1.getTradePair)(id);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.getTradePairHandler = getTradePairHandler;
const createTradePairHandler = async (req, res, next) => {
    try {
        const { baseItemId, quoteAsset, quoteItemId, minQuantity, pricePrecision } = req.body;
        const result = await (0, trade_pair_service_1.createTradePair)({
            baseItemId,
            quoteAsset,
            quoteItemId,
            minQuantity,
            pricePrecision,
        });
        res.status(201).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.createTradePairHandler = createTradePairHandler;
const listPairsForItemHandler = async (req, res, next) => {
    try {
        const { itemId } = req.params;
        const result = await (0, trade_pair_service_1.listPairsForItem)(itemId);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.listPairsForItemHandler = listPairsForItemHandler;
const listTradeableItemsHandler = async (req, res, next) => {
    try {
        const result = await (0, trade_pair_service_1.listTradeableItems)();
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.listTradeableItemsHandler = listTradeableItemsHandler;
//# sourceMappingURL=trade.pair.controller.js.map