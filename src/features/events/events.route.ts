/**
 * FAZ-4 — Live Events route'ları. İş mantığının tamamı events.service.ts'de
 * (dark-launch flag, server-authoritative skor, deterministik settlement) —
 * route thin kalır.
 *
 *   GET  /events/calendar             → { available, now?, soon?, past? }
 *   GET  /events/:code                → event detay + user entry + rank
 *   POST /events/:code/enroll         → { enrolled }
 *   GET  /events/:code/leaderboard    → { entries, me }
 */

import { Router, Response, NextFunction } from 'express';
import { AuthRequest } from '../../core/types/request';
import { HttpError } from '../../core/types/error';
import {
  getEventCalendar,
  getEventDetail,
  enrollEvent,
  getEventLeaderboard,
} from './events.service';

const router = Router();

router.get('/calendar', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    res.status(200).json({ data: await getEventCalendar(userId) });
  } catch (error) {
    next(error);
  }
});

router.get('/:code/leaderboard', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    res.status(200).json({ data: await getEventLeaderboard(userId, req.params.code) });
  } catch (error) {
    next(error);
  }
});

router.post('/:code/enroll', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    res.status(200).json({ data: await enrollEvent(userId, req.params.code) });
  } catch (error) {
    next(error);
  }
});

router.get('/:code', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    res.status(200).json({ data: await getEventDetail(userId, req.params.code) });
  } catch (error) {
    next(error);
  }
});

export default router;
