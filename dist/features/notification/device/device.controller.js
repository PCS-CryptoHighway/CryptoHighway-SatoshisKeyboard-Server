"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.revokeDeviceTokenHandler = exports.getActiveDeviceTokensHandler = exports.createDeviceTokenHandler = void 0;
const device_service_1 = require("./device.service");
const error_1 = require("../../../core/types/error");
//TODO: Testler yazılacak
const createDeviceTokenHandler = async (req, res, next) => {
    try {
        const result = await (0, device_service_1.createOrRefreshDeviceToken)({ ...req.body, userId: req.user?.uid });
        res.status(201).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.createDeviceTokenHandler = createDeviceTokenHandler;
const getActiveDeviceTokensHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId) {
            throw new error_1.HttpError(403, 'Unauthorized request', undefined, error_1.ErrorCode.INVALID_CREDENTIAL);
        }
        const result = await (0, device_service_1.getActiveDeviceTokensByUserId)(userId);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.getActiveDeviceTokensHandler = getActiveDeviceTokensHandler;
const revokeDeviceTokenHandler = async (req, res, next) => {
    try {
        const { id: tokenId } = req.params;
        const result = await (0, device_service_1.revokeDeviceToken)(tokenId);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.revokeDeviceTokenHandler = revokeDeviceTokenHandler;
//# sourceMappingURL=device.controller.js.map