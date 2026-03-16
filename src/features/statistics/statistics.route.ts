import { Router } from 'express';
import { getUserLeaderboardStatisticsHandler } from './statistics.controller';

const router = Router();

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
router.get('/:userId/:title', getUserLeaderboardStatisticsHandler);

export default router;
