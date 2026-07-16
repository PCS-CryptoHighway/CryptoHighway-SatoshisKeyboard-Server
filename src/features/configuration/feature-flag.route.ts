/**
 * FeatureFlag route'ları — FAZ-0.
 *   GET  /config/flags   → auth'lu kullanıcı: kendi evaluate edilmiş flag seti
 *   GET  /config/flags/admin  → admin: ham flag listesi
 *   PUT  /config/flags/admin  → admin: upsert (key body'de)
 */

import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AuthRequest } from '../../core/types/request';
import { HttpError } from '../../core/types/error';
import { evaluateFlagsForUser, listFlags, upsertFlag } from './feature-flag.service';

const router = Router();

const upsertFlagSchema = z.object({
  key: z.string().min(1).max(64),
  enabled: z.boolean().optional(),
  rolloutPercent: z.number().int().min(0).max(100).optional(),
  payload: z.unknown().optional(),
  description: z.string().max(500).optional(),
});

router.get('/flags', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const flags = await evaluateFlagsForUser(userId);
    res.status(200).json({ data: flags });
  } catch (error) {
    next(error);
  }
});

router.get('/flags/admin', async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    res.status(200).json({ data: await listFlags() });
  } catch (error) {
    next(error);
  }
});

router.put('/flags/admin', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const cmd = upsertFlagSchema.parse(req.body);
    res.status(200).json({ data: await upsertFlag(cmd) });
  } catch (error) {
    next(error);
  }
});

export default router;
