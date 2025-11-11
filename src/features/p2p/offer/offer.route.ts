import { Router } from 'express';
import {
  cancelP2POfferHandler,
  createP2POfferHandler,
  listP2POffersHandler,
} from './offer.controller';
import { createP2POfferRequestSchema } from './offer.schema';
import { validator } from '../../../core/middlewares/validator';
import { listItemRequestSchema } from '../../../core/types/schema';
import { requirePermission } from '../../../core/middlewares/permission';

const router = Router();

router.post(
  '/',
  requirePermission('offer/CREATE', ['USER']),
  validator(createP2POfferRequestSchema),
  createP2POfferHandler,
);
router.delete('/:id', requirePermission('offer/DELETE', ['USER']), cancelP2POfferHandler);
router.get(
  '/',
  requirePermission('offer/READ', ['USER', 'ADMIN']),
  validator(listItemRequestSchema),
  listP2POffersHandler,
);

export default router;
