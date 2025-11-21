"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getLeaderboardHandler = void 0;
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
//# sourceMappingURL=leaderboard.controller.js.map