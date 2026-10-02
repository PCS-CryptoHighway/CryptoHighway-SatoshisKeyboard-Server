/**
 * COMMUNITY — Doctrine Orders route'ları. İş mantığı orders.service.ts'de
 * (flag gate, server-authoritative Order, per-capita standings) — route thin.
 *
 *   GET  /orders/standings            → { available, weekKey?, settlementAt?, orders?, me? }
 *   GET  /orders/feed                 → { available, feed? }  (SALUTE durumu dahil)
 *   POST /orders/feed/:id/salute      → { feedEventId, salutes, saluted, fresh, allowance }
 *
 * 🔴 2026-09-10 — bu router'da 2026-09-10 sabahına kadar **TEK** uç vardı
 * (GET /standings). Yani tarikatın topluluk akışı yapısal olarak salt-okurdu:
 * oyuncunun elinde bir fiil yoktu. SALUTE o boşluğu kapatır ve hakkı LFA'dan
 * kazandırır (bkz. `orders.salute.service.ts` başlığı).
 */

import { Router, Response, NextFunction } from 'express';
import { AuthRequest } from '../../core/types/request';
import { HttpError } from '../../core/types/error';
import { getOrderStandings } from './orders.service';
import { getSaluteFeed, saluteFeedEvent } from './orders.salute.service';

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

router.get('/feed', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    res.status(200).json({ data: await getSaluteFeed(userId) });
  } catch (error) {
    next(error);
  }
});

router.post('/feed/:id/salute', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    // `as` DENETLEMEZ, SUSTURUR — dış girdi elle daraltılır.
    const raw: unknown = req.params.id;
    if (typeof raw !== 'string' || raw.length === 0 || raw.length > 64) {
      throw new HttpError(400, 'Invalid moment id', { code: 'SALUTE_BAD_ID' }, 'SALUTE_BAD_ID');
    }
    res.status(200).json({ data: await saluteFeedEvent(userId, raw) });
  } catch (error) {
    next(error);
  }
});

export default router;
