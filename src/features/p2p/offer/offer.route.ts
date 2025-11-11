import { Router } from 'express';
import {
  cancelP2POfferHandler,
  createP2POfferHandler,
  listP2POffersHandler,
} from './offer.controller';
import { createP2POfferRequestSchema } from './offer.schema';
import { validator } from '../../../core/middlewares/validator';
import { listItemRequestSchema } from '../../../core/types/schema';

const router = Router();

router.post('/', validator(createP2POfferRequestSchema), createP2POfferHandler);
router.delete('/:id', cancelP2POfferHandler);
router.get('/', validator(listItemRequestSchema), listP2POffersHandler);

export default router;
