import { Router } from 'express';
import { getTodayChallengeHandler } from './daily-challenge.controller';

const router = Router();

/**
 * @openapi
 * /daily-challenge/today:
 *   get:
 *     summary: Bugünkü LFA Daily Challenge modifier'ı
 *     tags: [DailyChallenge]
 *     responses:
 *       200:
 *         description: Today's modifier + reset time
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   properties:
 *                     date: { type: string, example: '2026-04-26' }
 *                     modifier:
 *                       type: object
 *                       properties:
 *                         id: { type: string, example: 'FIRE_ONLY' }
 *                         title: { type: string, example: 'Fire Only' }
 *                         description: { type: string }
 *                         bonusMultiplier: { type: number, example: 0.5 }
 *                         targetScore: { type: number, example: 50 }
 *                     resetsAt: { type: string, format: date-time }
 *                     serverTime: { type: string, format: date-time }
 */
router.get('/today', getTodayChallengeHandler);

export default router;
