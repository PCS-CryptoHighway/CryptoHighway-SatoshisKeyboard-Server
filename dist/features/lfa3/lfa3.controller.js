"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUserLfa3StatsHandler = exports.submitLfa3ScoreHandler = exports.claimLfa3Handler = void 0;
const lfa3_service_1 = require("./lfa3.service");
const error_1 = require("../../core/types/error");
const claimLfa3Handler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        const command = {
            userId,
            combo: req.body.combo,
        };
        await (0, lfa3_service_1.claimLfa3)(command);
        res.status(204).send();
    }
    catch (error) {
        next(error);
    }
};
exports.claimLfa3Handler = claimLfa3Handler;
const submitLfa3ScoreHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        const { combo } = req.body;
        const command = {
            userId,
            combo,
        };
        await (0, lfa3_service_1.submitLfa3Score)(command);
        res.status(204).send();
    }
    catch (error) {
        next(error);
    }
};
exports.submitLfa3ScoreHandler = submitLfa3ScoreHandler;
const getUserLfa3StatsHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId) {
            throw new error_1.HttpError(401, 'Unauthorized');
        }
        const { periodType } = req.query;
        const stats = await (0, lfa3_service_1.getUserLfa3Stats)(userId, periodType);
        res.json({ data: stats });
    }
    catch (error) {
        next(error);
    }
};
exports.getUserLfa3StatsHandler = getUserLfa3StatsHandler;
//# sourceMappingURL=lfa3.controller.js.map