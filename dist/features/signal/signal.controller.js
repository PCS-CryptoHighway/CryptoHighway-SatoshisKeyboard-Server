"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSignalPositionsHandler = exports.applySignalHandler = exports.getCurrentSignalHandler = exports.createSignalHandler = void 0;
const signal_service_1 = require("./signal.service");
const error_1 = require("../../core/types/error");
//TODO: TESTLER YAZILACAK
const createSignalHandler = async (req, res, next) => {
    try {
        const result = await (0, signal_service_1.createSignal)(req.body);
        res.status(201).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.createSignalHandler = createSignalHandler;
const getCurrentSignalHandler = async (req, res, next) => {
    try {
        const result = await (0, signal_service_1.getCurrentSignal)();
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.getCurrentSignalHandler = getCurrentSignalHandler;
const applySignalHandler = async (req, res, next) => {
    try {
        if (!req.user)
            throw new error_1.HttpError(401, 'Unauthorized');
        const result = await (0, signal_service_1.applySignal)(req.user.uid);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.applySignalHandler = applySignalHandler;
const getSignalPositionsHandler = async (req, res, next) => {
    try {
        if (!req.user)
            throw new error_1.HttpError(401, 'Unauthorized');
        const result = await (0, signal_service_1.getSignalPositions)(req.user.uid);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.getSignalPositionsHandler = getSignalPositionsHandler;
//# sourceMappingURL=signal.controller.js.map