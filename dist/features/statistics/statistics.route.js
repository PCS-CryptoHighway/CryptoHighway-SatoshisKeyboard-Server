"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const statistics_controller_1 = require("./statistics.controller");
const router = (0, express_1.Router)();
// GET /statistics/leaderboard/:title - Kullanıcının leaderboard istatistikleri
/**
 * @openapi
 * /statistics/{userId}/{title}:
 *   get:
 *     summary: Kullanıcının liderlik tablosu istatistikleri
 *     tags: [Statistics]
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: title
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Liderlik istatistikleri
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/:userId/:title', statistics_controller_1.getUserLeaderboardStatisticsHandler);
exports.default = router;
//# sourceMappingURL=statistics.route.js.map