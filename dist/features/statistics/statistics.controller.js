"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUserLeaderboardStatisticsHandler = void 0;
const statistics_service_1 = require("./statistics.service");
const getUserLeaderboardStatisticsHandler = async (req, res, next) => {
    try {
        const { title, userId } = req.params;
        const result = await (0, statistics_service_1.getUserLeaderboardStatistics)(userId, title);
        res.json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.getUserLeaderboardStatisticsHandler = getUserLeaderboardStatisticsHandler;
//# sourceMappingURL=statistics.controller.js.map