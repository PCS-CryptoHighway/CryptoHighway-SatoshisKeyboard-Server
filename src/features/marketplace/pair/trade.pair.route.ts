import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import {
  listTradePairsHandler,
  getTradePairHandler,
  createTradePairHandler,
  listPairsForItemHandler,
  listTradeableItemsHandler,
} from './trade.pair.controller';
import { idParamSchema } from '../../../core/types/schema';
import { z } from 'zod';
import { requirePermission } from '../../../core/middlewares/permission';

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
router.post(
  '/',
  requirePermission('ADMIN'),
  validator(createTradePairSchema),
  createTradePairHandler,
);

// List tradeable items (unique base items)
router.get('/items/tradeable', listTradeableItemsHandler);

// List pairs for specific base item
router.get(
  '/for-item/:itemId',
  validator(z.object({ params: z.object({ itemId: z.string().uuid() }) })),
  listPairsForItemHandler,
);

export default router;
