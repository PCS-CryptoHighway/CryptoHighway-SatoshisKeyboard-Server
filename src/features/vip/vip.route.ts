/**
 * FAZ-5 — VIP route'ları. İş mantığı vip.service.ts'de (flag gate, lifetime
 * rank, POWER-yasağı, leaderboard-score-safe kozmetik) — route thin.
 *
 *   GET  /vip/status       → VipStatus { available, tier, lifetimePoints, ... }
 *   POST /vip/cosmetics     → { <userId>: {tier, frameMotif, color} }  body {userIds}
 */

import { Router, Response, NextFunction } from 'express';
import { AuthRequest } from '../../core/types/request';
import { HttpError } from '../../core/types/error';
import { getVipStatus, getVipCosmetics } from './vip.service';

const router = Router();

router.get('/status', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    res.status(200).json({ data: await getVipStatus(userId) });
  } catch (error) {
    next(error);
  }
});

router.post('/cosmetics', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const { userIds } = (req.body ?? {}) as { userIds?: unknown };
    const ids = Array.isArray(userIds) ? userIds.filter((x): x is string => typeof x === 'string').slice(0, 100) : [];
    res.status(200).json({ data: await getVipCosmetics(userId, ids) });
  } catch (error) {
    next(error);
  }
});

export default router;
