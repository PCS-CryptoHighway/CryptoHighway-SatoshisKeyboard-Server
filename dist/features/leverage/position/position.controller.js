"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPositionsHandler = exports.addOrderHandler = exports.closePositionHandler = void 0;
const position_service_1 = require("./position.service");
const schema_1 = require("../../../core/types/schema");
const error_1 = require("../../../core/types/error");
const position_service_2 = require("./position.service");
const client_1 = require("@prisma/client");
const closePositionHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId) {
            throw new error_1.HttpError(403, 'Unauthorized request', undefined, error_1.ErrorCode.INVALID_CREDENTIAL);
        }
        const { id: positionId } = req.params;
        const result = await (0, position_service_1.closePosition)({
            positionId,
            userId,
            closeReason: client_1.PositionCloseReason.MANUAL,
        });
        if (!result) {
            throw new error_1.HttpError(404, 'Position not found', undefined, error_1.ErrorCode.ENTITY_NOT_FOUND);
        }
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.closePositionHandler = closePositionHandler;
const addOrderHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId) {
            throw new error_1.HttpError(403, 'Unauthorized request', undefined, error_1.ErrorCode.INVALID_CREDENTIAL);
        }
        const { id: positionId } = req.params;
        const { stopLossPrice, takeProfitPrice } = req.body;
        const result = await (0, position_service_1.addOrder)(positionId, userId, {
            stopLossPrice,
            takeProfitPrice,
        });
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.addOrderHandler = addOrderHandler;
const getPositionsHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId) {
            throw new error_1.HttpError(403, 'Unauthorized request', undefined, error_1.ErrorCode.INVALID_CREDENTIAL);
        }
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const positions = await (0, position_service_2.getPositions)(query, userId);
        res.status(200).json(positions);
    }
    catch (error) {
        next(error);
    }
};
exports.getPositionsHandler = getPositionsHandler;
//# sourceMappingURL=position.controller.js.map