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
router.post(
  '/',
  requirePermission('offer/CREATE', ['USER']),
  validator(createOfferRequestSchema),
  createOfferHandler,
);

router.delete(
  '/:id',
  requirePermission('offer/DELETE', ['USER']),
  validator(deleteOfferRequestSchema),
  deleteOfferHandler,
);

router.get(
  '/:id',
  requirePermission('offer/READ', ['USER', 'ADMIN']),
  validator(getOfferRequestSchema),
  getOfferHandler,
);

router.get(
  '/',
  requirePermission('offer/READ', ['USER', 'ADMIN']),
  validator(listItemRequestSchema),
  listOfferHandler,
);

router.post('/:id/accept', requirePermission('offer/ACCEPT', ['USER']), acceptOfferHandler);

export default router;
