import { Router } from 'express';
import { requirePermission } from '../../core/middlewares/permission';
import { validator } from '../../core/middlewares/validator';
import { listItemRequestSchema } from '../../core/types/schema';
import {
  acceptOfferHandler,
  createOfferHandler,
  deleteOfferHandler,
  getOfferHandler,
  listOfferHandler,
} from './offer.controller';
import {
  createOfferRequestSchema,
  deleteOfferRequestSchema,
  getOfferRequestSchema,
} from './offer.schema';
import './offer.rule';

const router = Router();

/**
 * Offer Routes
 * POST   /        -> Teklif oluştur
 * DELETE /:id     -> Teklifi iptal et (CANCELLED)
 * GET    /:id     -> Teklif getir (includes destekler)
 * GET    /        -> Teklif listele
 * POST   /:id/accept -> Teklifi kabul et (trade oluşturur)
 */
router.post('/', validator(createOfferRequestSchema), createOfferHandler);

router.delete('/:id', validator(deleteOfferRequestSchema), deleteOfferHandler);

router.get('/:id', validator(getOfferRequestSchema), getOfferHandler);

router.get('/', validator(listItemRequestSchema), listOfferHandler);

router.post('/:id/accept', acceptOfferHandler);

export default router;
