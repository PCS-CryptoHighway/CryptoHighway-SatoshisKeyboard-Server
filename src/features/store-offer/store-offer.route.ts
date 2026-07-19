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
import { getOfferRail, recordOfferEvent } from '../offer-engine/offer-engine.service';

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

// Dalga 9 (FAZ-1 offer-engine v1) — kişiselleştirilmiş teklif rayı.
// İş mantığı offer-engine.service'te (dark-launch + suppress + dürüst
// pencere); route thin kalır.
router.get('/rail', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    res.status(200).json({ data: await getOfferRail(userId) });
  } catch (error) {
    next(error);
  }
});

// Huni telemetrisi: view | tap | purchase | dismiss.
router.post('/event', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const { templateCode, type } = (req.body ?? {}) as {
      templateCode?: string;
      type?: string;
    };
    if (!templateCode || !type) throw new HttpError(400, 'templateCode and type required');
    await recordOfferEvent(userId, templateCode, type);
    res.status(200).json({ data: { ok: true } });
  } catch (error) {
    next(error);
  }
});

export default router;
