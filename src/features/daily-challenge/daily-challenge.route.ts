import { Router } from 'express';
import { requirePermission } from '../../core/middlewares/permission';
import {
  getTodayChallengeHandler,
  getUserChallengeStatusHandler,
  claimDailyRewardHandler,
  setDailyMarketOfferHandler,
} from './daily-challenge.controller';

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

/**
 * @openapi
 * /daily-challenge/status:
 *   get:
 *     summary: User'ın bugünkü ilerlemesi + claim eligibility
 *     tags: [DailyChallenge]
 */
router.get('/status', getUserChallengeStatusHandler);

/**
 * @openapi
 * /daily-challenge/claim:
 *   post:
 *     summary: Daily challenge ödülünü iste — threshold sunucuda doğrulanır
 *     tags: [DailyChallenge]
 */
router.post('/claim', claimDailyRewardHandler);

/**
 * @openapi
 * /daily-challenge/admin/market-offer:
 *   post:
 *     summary: Admin set new sticky daily market offer (Apple-compliant — web only)
 *     tags: [DailyChallenge]
 *     description: |
 *       Sets a new sticky daily market offer. The latest insert becomes the
 *       current offer served via /daily-challenge/today. Previous offer stays
 *       until next admin set (no automatic daily rotation).
 *
 *       Auth: requires ADMIN role.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [coin, side, sizeP1x, leverage]
 *             properties:
 *               coin: { type: string, example: 'BTC' }
 *               side: { type: string, example: 'REINFORCE' }
 *               sizeP1x: { type: number, example: 10000 }
 *               leverage: { type: integer, example: 5 }
 *               note: { type: string, nullable: true }
 */
router.post(
  '/admin/market-offer',
  requirePermission('daily-challenge/MANAGE', ['ADMIN']),
  setDailyMarketOfferHandler,
);

export default router;
