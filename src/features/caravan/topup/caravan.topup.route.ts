import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import { requirePermission } from '../../../core/middlewares/permission';
import {
  createTopUpRequestSchema,
  deleteTopUpRequestSchema,
  getTopUpRequestSchema,
  updateTopUpRequestSchema,
} from './caravan.topup.schema';
import {
  createTopUpHandler,
  updateTopUpHandler,
  deleteTopUpHandler,
  getTopUpHandler,
  listTopUpHandler,
} from './caravan.topup.controller';
import { listItemRequestSchema } from '../../../core/types/schema';

const router = Router();

/**
 * Caravan TopUp Routes
 * POST   /      -> TopUp oluştur
 * PUT    /:id   -> TopUp güncelle
 * DELETE /:id   -> TopUp sil
 * GET    /:id   -> TopUp getir
 * GET    /      -> TopUp listele
 */
router.post(
  '/',
  requirePermission('topup/CREATE', ['ADMIN']),
  validator(createTopUpRequestSchema),
  createTopUpHandler,
);

router.put(
  '/:id',
  requirePermission('topup/UPDATE', ['ADMIN']),
  validator(updateTopUpRequestSchema),
  updateTopUpHandler,
);

router.delete(
  '/:id',
  requirePermission('topup/DELETE', ['ADMIN']),
  validator(deleteTopUpRequestSchema),
  deleteTopUpHandler,
);

router.get(
  '/:id',
  requirePermission('topup/READ', ['ADMIN']),
  validator(getTopUpRequestSchema),
  getTopUpHandler,
);

router.get(
  '/',
  requirePermission('topup/READ', ['ADMIN']),
  validator(listItemRequestSchema),
  listTopUpHandler,
);

export default router;
