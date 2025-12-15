"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.submitLfaScoreHandler = exports.claimLfaHandler = void 0;
const lfa_service_1 = require("./lfa.service");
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
        const { score } = req.body;
        const command = {
            userId,
            score,
        };
        await (0, lfa_service_1.submitLfaScore)(command);
        res.status(204).send();
    }
    catch (error) {
        next(error);
    }
};
exports.submitLfaScoreHandler = submitLfaScoreHandler;
//# sourceMappingURL=lfa.controller.js.map