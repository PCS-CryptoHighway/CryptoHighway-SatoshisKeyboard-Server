"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUserLfaStatsHandler = exports.submitLfaScoreHandler = exports.claimLfaHandler = void 0;
const lfa_service_1 = require("./lfa.service");
const error_1 = require("../../core/types/error");
const claimLfaHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        const command = {
            userId,
            combo: req.body.combo,
        };
        await (0, lfa_service_1.claimLfa)(command);
        res.status(204).send();
    }
    catch (error) {
        next(error);
    }
};
exports.claimLfaHandler = claimLfaHandler;
const submitLfaScoreHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        const { score, mr } = req.body;
        const command = {
            userId,
            score,
            mr,
        };
        await (0, lfa_service_1.submitLfaScore)(command);
        res.status(204).send();
    }
    catch (error) {
        next(error);
    }
};
exports.submitLfaScoreHandler = submitLfaScoreHandler;
const getUserLfaStatsHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId) {
            throw new error_1.HttpError(401, 'Unauthorized');
        }
        const { periodType } = req.query;
        const stats = await (0, lfa_service_1.getUserLfaStats)(userId, periodType);
        res.json({ data: stats });
    }
    catch (error) {
        next(error);
    }
};
exports.getUserLfaStatsHandler = getUserLfaStatsHandler;
//# sourceMappingURL=lfa.controller.js.map