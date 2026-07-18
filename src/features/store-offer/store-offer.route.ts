/**
 * Store Offers — FAZ-1 (Genesis Founder penceresi).
 *
 *   GET /store-offers/founder → { available, pack?, windowEndsAt?, serverNow }
 *
 * İş mantığının tamamı store-offer.service.ts'de (dark-launch flag'i,
 * server-side pencere, pack-spesifik non-consumable kontrolü ve
 * spendVelocity baskılaması dahil) — route thin kalır.
 */

import { Router, Response, NextFunction } from 'express';
import { AuthRequest } from '../../core/types/request';
import { HttpError } from '../../core/types/error';
import { getFounderOffer } from './store-offer.service';

const router = Router();

router.get('/founder', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    res.status(200).json({ data: await getFounderOffer(userId) });
  } catch (error) {
    next(error);
  }
});

export default router;
