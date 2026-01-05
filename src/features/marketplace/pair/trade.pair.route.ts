import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import {
  listTradePairsHandler,
  getTradePairHandler,
  createTradePairHandler,
} from './trade.pair.controller';
import { idParamSchema } from '../../../core/types/schema';
import { z } from 'zod';

const createTradePairSchema = z.object({
  body: z.object({
    baseItemId: z.string().uuid('baseItemId must be a valid UUID'),
    quoteAsset: z.enum(['USD', 'ITEM']),
    quoteItemId: z.string().uuid('quoteItemId must be a valid UUID').optional(),
    minQuantity: z.number().int().min(1).optional(),
    pricePrecision: z.number().int().min(0).max(8).optional(),
  }),
});

const router = Router();

// List all active trade pairs
router.get('/', listTradePairsHandler);

// Get single trade pair
router.get('/:id', validator(idParamSchema), getTradePairHandler);

// Create trade pair (Admin only)
router.post('/', validator(createTradePairSchema), createTradePairHandler);

export default router;
