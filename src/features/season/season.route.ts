/**
 * FAZ-3 — Highway Pass (Season) route'ları. İş mantığının tamamı
 * season.service.ts'de (dark-launch flag'i, server-authoritative XP, idempotent
 * claim) — route thin kalır.
 *
 *   GET  /season/home       → SeasonHome { available, season?, progress?, tiers? }
 *   POST /season/claim      → SeasonClaimResult   body: { tier, track }
 *   POST /season/claim-all  → { granted: [...] }  (retro-unlock kaskadı)
 */

import { Router, Response, NextFunction } from 'express';
import { AuthRequest } from '../../core/types/request';
import { HttpError } from '../../core/types/error';
import { getSeasonHome, claimReward, claimAll } from './season.service';

const router = Router();

router.get('/home', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    res.status(200).json({ data: await getSeasonHome(userId) });
  } catch (error) {
    next(error);
  }
});

router.post('/claim', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const { tier, track } = (req.body ?? {}) as { tier?: number; track?: string };
    if (typeof tier !== 'number' || !track) throw new HttpError(400, 'tier and track required');
    res.status(200).json({ data: await claimReward(userId, tier, track) });
  } catch (error) {
    next(error);
  }
});

router.post('/claim-all', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    res.status(200).json({ data: await claimAll(userId) });
  } catch (error) {
    next(error);
  }
});

export default router;
