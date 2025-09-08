import { Router } from 'express';
import { requirePermission } from '../../../core/middlewares/permission';
import { validator } from '../../../core/middlewares/validator';
import { listItemRequestSchema } from '../../../core/types/schema';
import {
  addRotationItemsRequestSchema,
  createRotationRequestSchema,
  deleteRotationItemsRequestSchema,
  deleteRotationRequestSchema,
  getRotationRequestSchema,
  updateRotationRequestSchema,
} from './caravan.rotation.schema';
import {
  addRotationItemsHandler,
  createRotationHandler,
  deleteRotationHandler,
  deleteRotationItemsHandler,
  getCurrentRotationHandler,
  getRotationHandler,
  listRotationHandler,
  updateRotationHandler,
} from './caravan.rotation.controller';
import './caravan.rotation.rules';

const router = Router();

/**
 * Caravan Rotation Routes
 * GET    /current     -> Aktif rotation ve item'ları
 * POST   /            -> Rotation oluştur
 * PUT    /:id         -> Rotation güncelle
 * DELETE /:id         -> Rotation sil
 * GET    /:id         -> Rotation getir
 * GET    /            -> Rotation listele
 * POST   /:id/items   -> Rotation'a item ekle
 * DELETE /:id/items   -> Rotation'dan item sil
 */
router.get('/current', getCurrentRotationHandler);
router.post('/', validator(createRotationRequestSchema), createRotationHandler);
router.put('/:id', validator(updateRotationRequestSchema), updateRotationHandler);
router.delete('/:id', validator(deleteRotationRequestSchema), deleteRotationHandler);
router.get('/:id', validator(getRotationRequestSchema), getRotationHandler);
router.get('/', validator(listItemRequestSchema), listRotationHandler);
router.post('/:id/items', validator(addRotationItemsRequestSchema), addRotationItemsHandler);
router.delete(
  '/:id/items',
  validator(deleteRotationItemsRequestSchema),
  deleteRotationItemsHandler,
);

export default router;
