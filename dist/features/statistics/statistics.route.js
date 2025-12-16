"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const statistics_controller_1 = require("./statistics.controller");
const router = (0, express_1.Router)();
// GET /statistics/leaderboard/:title - Kullanıcının leaderboard istatistikleri
router.get('/:userId/:title', statistics_controller_1.getUserLeaderboardStatisticsHandler);
exports.default = router;
//# sourceMappingURL=statistics.route.js.map