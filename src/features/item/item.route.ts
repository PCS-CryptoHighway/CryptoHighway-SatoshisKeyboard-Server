import { Router } from 'express';
import { validator } from '../../core/middlewares/validator';
import {
  createItemRequestSchema,
  updateItemRequestSchema,
  deleteItemRequestSchema,
  getItemRequestSchema,
} from './item.schema';
import {
  createItemHandler,
  deleteItemHandler,
  getItemHandler,
  listItemHandler,
  updateItemHandler,
} from './item.controller';
import { listItemRequestSchema } from '../../core/types/schema';
import { requirePermission } from '../../core/middlewares/permission';

const router = Router();

/**
 * Item Routes
 * POST   /      -> Item oluştur
 * PUT    /:id   -> Item güncelle
 * DELETE /:id   -> Item sil
 * GET    /:id   -> Item getir (includes destekler)
 * GET    /      -> Item listele
 */
router.post('/', validator(createItemRequestSchema), createItemHandler);
router.put('/:id', validator(updateItemRequestSchema), updateItemHandler);
router.delete('/:id', validator(deleteItemRequestSchema), deleteItemHandler);
router.get('/:id', validator(getItemRequestSchema), getItemHandler);
router.get('/', validator(listItemRequestSchema), listItemHandler);

export default router;
