"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.finishMergefallHandler = exports.submitMergefallScoreHandler = exports.createMergefallHandler = void 0;
const mergefall_service_1 = require("./mergefall.service");
const createMergefallHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        const mergefall = await (0, mergefall_service_1.createMergefall)({ userId });
        res.status(201).json({ data: mergefall });
    }
    catch (error) {
        next(error);
    }
};
exports.createMergefallHandler = createMergefallHandler;
const submitMergefallScoreHandler = async (req, res, next) => {
    try {
        const { tier } = req.body;
        const userId = req.user?.uid;
        const id = req.params.id;
        const mergefall = await (0, mergefall_service_1.submitMergefallScore)({ userId, mergefallId: id, tier });
        res.status(200).json({ data: mergefall });
    }
    catch (error) {
        next(error);
    }
};
exports.submitMergefallScoreHandler = submitMergefallScoreHandler;
const finishMergefallHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        const id = req.params.id;
        const mergefall = await (0, mergefall_service_1.finishMergefall)({ userId, mergefallId: id });
        res.status(200).json({ data: mergefall });
    }
    catch (error) {
        next(error);
    }
};
exports.finishMergefallHandler = finishMergefallHandler;
//# sourceMappingURL=mergefall.controller.js.map