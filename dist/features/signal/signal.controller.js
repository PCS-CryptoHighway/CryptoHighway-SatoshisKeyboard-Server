"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCurrentSignalHandler = exports.createSignalHandler = void 0;
const signal_service_1 = require("./signal.service");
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
//# sourceMappingURL=signal.controller.js.map