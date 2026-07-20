/**
 * Faz A (FightArena v2 "DŌJŌ") — route katmanı.
 *
 *   GET  /fight-arena/home        → { available, daily?, rewardTable?, katas? }
 *   POST /fight-arena/run/start   → { runId, kata, bestTape, nextRewardPercent }   body: { kataId }
 *   POST /fight-arena/run/finish  → tören payload'ı                                 body: { runId, tape }
 *
 * İş mantığının tamamı fightarena.service.ts'de (dark-launch flag'i,
 * server-authoritative re-sim, slot şeması) — route thin kalır.
 * Eski photon /fightarena feature'ından TAMAMEN bağımsız temiz yol.
 */

import { Router, Response, NextFunction } from 'express';
import { AuthRequest } from '../../core/types/request';
import { HttpError } from '../../core/types/error';
import {
  getFightArenaHome,
  startFightArenaRun,
  finishFightArenaRun,
} from './fightarena.service';

const router = Router();

router.get('/home', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    res.status(200).json({ data: await getFightArenaHome(userId) });
  } catch (error) {
    next(error);
  }
});

router.post('/run/start', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const { kataId } = (req.body ?? {}) as { kataId?: string };
    if (!kataId) throw new HttpError(400, 'kataId required');
    res.status(200).json({ data: await startFightArenaRun(userId, kataId) });
  } catch (error) {
    next(error);
  }
});

router.post('/run/finish', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const { runId, tape } = (req.body ?? {}) as { runId?: string; tape?: unknown };
    if (!runId) throw new HttpError(400, 'runId required');
    res.status(200).json({ data: await finishFightArenaRun(userId, runId, tape) });
  } catch (error) {
    next(error);
  }
});

export default router;
