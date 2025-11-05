"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listLeaderboardScoreHandler = void 0;
const leaderboard_score_service_1 = require("./leaderboard.score.service");
const schema_1 = require("../../../core/types/schema");
const listLeaderboardScoreHandler = async (req, res, next) => {
    try {
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, leaderboard_score_service_1.listLeaderboardScore)(query);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.listLeaderboardScoreHandler = listLeaderboardScoreHandler;
//# sourceMappingURL=leaderboard.score.controller.js.map