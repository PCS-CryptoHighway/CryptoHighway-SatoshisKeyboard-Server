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

router.post(
  '/',
  requirePermission('category/CREATE', ['ADMIN']),
  validator(createCategoryRequestSchema),
  createCategoryHandler,
);

router.put(
  '/:id',
  requirePermission('category/UPDATE', ['ADMIN']),
  validator(updateCategoryRequestSchema),
  updateCategoryHandler,
);

router.delete(
  '/:id',
  requirePermission('category/DELETE', ['ADMIN']),
  validator(deleteCategoryRequestSchema),
  deleteCategoryHandler,
);

router.get(
  '/:id',
  requirePermission('category/READ', ['ADMIN', 'USER']),
  validator(getCategoryRequestSchema),
  getCategoryHandler,
);

router.get(
  '/',
  requirePermission('category/QUERY', ['ADMIN', 'USER']),
  validator(listItemRequestSchema),
  listCategoryHandler,
);

router.get(
  '/:id/items',
  requirePermission('category/GET_ITEMS', ['ADMIN']),
  validator(getCategoryRequestSchema),
  getCategoryItemsHandler,
);

export default router;
