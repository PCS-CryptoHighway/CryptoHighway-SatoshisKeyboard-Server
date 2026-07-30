/**
 * REFORGE TRIAL — MLBB trial DNA'sı: geçici yüksek-tier Keyboard/RefineMaster tadı.
 *
 *   GET  /trial/reforge/status → durum (dumb-render; tüm karar server)
 *   POST /trial/reforge/start  → idempotent başlatma (body'siz)
 *
 * İş mantığı trial.service.ts'de (REFORGE_TRIAL_ENABLED çift-karanlık,
 * kullanım sayacı, dürüst pencere) — route thin kalır (quest.route deseni).
 */

import { Router, Response, NextFunction } from 'express';
import { AuthRequest } from '../../core/types/request';
import { HttpError } from '../../core/types/error';
import { getReforgeTrialStatus, startReforgeTrial } from './trial.service';

const router = Router();

router.get('/reforge/status', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    res.status(200).json({ data: await getReforgeTrialStatus(userId) });
  } catch (error) {
    next(error);
  }
});

router.post('/reforge/start', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    res.status(200).json({ data: await startReforgeTrial(userId) });
  } catch (error) {
    next(error);
  }
});

export default router;
