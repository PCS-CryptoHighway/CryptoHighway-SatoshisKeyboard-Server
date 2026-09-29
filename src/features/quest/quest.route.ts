/**
 * Quest Engine v1 — Dalga 11 (FAZ-2).
 *
 *   GET  /quests/home  → { available, dayKey?, quests? }
 *   POST /quests/claim → { claimed, reward? }   body: { code }
 *
 * İş mantığının tamamı quest.service.ts'de (dark-launch flag'i, UTC gün
 * sınırı, idempotent claim) — route thin kalır.
 */

import { Router, Response, NextFunction } from 'express';
import { AuthRequest } from '../../core/types/request';
import { HttpError } from '../../core/types/error';
import { getQuestHome, claimQuest } from './quest.service';
import { dilOf } from '../sk-ilerleme/ilerleme.metin.tr';

const router = Router();

router.get('/home', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    res.status(200).json({ data: await getQuestHome(userId, new Date(), dilOf(req.locale)) });
  } catch (error) {
    next(error);
  }
});

router.post('/claim', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const { code } = (req.body ?? {}) as { code?: string };
    if (!code) throw new HttpError(400, 'code required');
    res.status(200).json({ data: await claimQuest(userId, code) });
  } catch (error) {
    next(error);
  }
});

export default router;
