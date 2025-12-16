"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUserLeaderboardSummaryHandler = exports.getLeaderboardHandler = void 0;
const leaderboard_service_1 = require("./leaderboard.service");
const schema_1 = require("../../core/types/schema");
const getLeaderboardHandler = async (req, res, next) => {
    try {
        const { title } = req.params;
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, leaderboard_service_1.getLeaderboard)(title, query);
        res.json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.getLeaderboardHandler = getLeaderboardHandler;
const getUserLeaderboardSummaryHandler = async (req, res, next) => {
    try {
        const { title } = req.params;
        const userId = req.user?.uid;
        if (!userId) {
            return res.status(401).json({ message: 'Unauthorized' });
        }
        const result = await (0, leaderboard_service_1.getUserLeaderboardSummary)(title, userId);
        res.json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.getUserLeaderboardSummaryHandler = getUserLeaderboardSummaryHandler;
//# sourceMappingURL=leaderboard.controller.js.map