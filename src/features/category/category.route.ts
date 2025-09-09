import { Router } from 'express';
import { requirePermission } from '../../core/middlewares/permission';
import { validator } from '../../core/middlewares/validator';
import {
  createCategoryHandler,
  deleteCategoryHandler,
  getCategoryHandler,
  getCategoryItemsHandler,
  listCategoryHandler,
  updateCategoryHandler,
} from './category.controller';
import {
  createCategoryRequestSchema,
  deleteCategoryRequestSchema,
  getCategoryRequestSchema,
  updateCategoryRequestSchema,
} from './category.schema';
import { listItemRequestSchema } from '../../core/types/schema';

const router = Router();

/**
 * Category Routes
 * POST   /            -> Kategori oluştur
 * PUT    /:id         -> Kategori güncelle
 * DELETE /:id         -> Kategori sil
 * GET    /:id         -> Kategori getir (includes destekler)
 * GET    /            -> Kategori listele
 * GET    /:id/items   -> Kategoriye bağlı item'lar
 */

router.post('/', validator(createCategoryRequestSchema), createCategoryHandler);

router.put('/:id', validator(updateCategoryRequestSchema), updateCategoryHandler);

router.delete('/:id', validator(deleteCategoryRequestSchema), deleteCategoryHandler);

router.get('/:id', validator(getCategoryRequestSchema), getCategoryHandler);

router.get('/', validator(listItemRequestSchema), listCategoryHandler);

router.get('/:id/items', validator(getCategoryRequestSchema), getCategoryItemsHandler);

export default router;
