"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.finishMatchAndSubmitScoreHandler = exports.createMatchHandler = void 0;
const match_service_1 = require("./match.service");
const createMatchHandler = async (req, res, next) => {
    try {
        const { roomId } = req.body;
        const userId = req.user?.uid || '';
        const command = { roomId, hostId: userId };
        const result = await (0, match_service_1.createMatch)(command);
        res.status(201).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.createMatchHandler = createMatchHandler;
const finishMatchAndSubmitScoreHandler = async (req, res, next) => {
    try {
        const { score, reward } = req.body;
        const matchId = req.params.id;
        const userId = req.user?.uid || '';
        const command = { score, reward, hostId: userId, matchId };
        const result = await (0, match_service_1.finishMatchAndSubmitScore)(command);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.finishMatchAndSubmitScoreHandler = finishMatchAndSubmitScoreHandler;
//# sourceMappingURL=match.controller.js.map