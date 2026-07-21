/**
 * COMMUNITY — Doctrine Orders route'ları. İş mantığı orders.service.ts'de
 * (flag gate, server-authoritative Order, per-capita standings) — route thin.
 *
 *   GET /orders/standings → { available, weekKey?, orders?, me? }
 */

import { Router, Response, NextFunction } from 'express';
import { AuthRequest } from '../../core/types/request';
import { HttpError } from '../../core/types/error';
import { getOrderStandings } from './orders.service';

const router = Router();

router.get('/standings', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    res.status(200).json({ data: await getOrderStandings(userId) });
  } catch (error) {
    next(error);
  }
});

export default router;
