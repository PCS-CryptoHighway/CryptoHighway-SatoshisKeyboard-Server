"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listP2PTradesHandler = exports.createP2PTradeHandler = void 0;
const trade_service_1 = require("./trade.service");
const error_1 = require("../../../core/types/error");
const schema_1 = require("../../../core/types/schema");
//TODO: Testler Yazılacak
const createP2PTradeHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId) {
            throw new error_1.HttpError(403, 'Unauthorized request', undefined, error_1.ErrorCode.INVALID_CREDENTIAL);
        }
        const result = await (0, trade_service_1.createP2PTrade)({
            ...req.body,
            buyerId: userId,
        });
        res.status(201).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.createP2PTradeHandler = createP2PTradeHandler;
const listP2PTradesHandler = async (req, res, next) => {
    try {
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, trade_service_1.listP2PTrades)(query);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.listP2PTradesHandler = listP2PTradesHandler;
//# sourceMappingURL=trade.controller.js.map