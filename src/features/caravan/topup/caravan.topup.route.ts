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

router.post(
  '/',
  requirePermission('permission/CREATE', ['ADMIN']),
  validator(createTopUpRequestSchema),
  createTopUpHandler,
);

router.put(
  '/:id',
  requirePermission('permission/UPDATE', ['ADMIN']),
  validator(updateTopUpRequestSchema),
  updateTopUpHandler,
);

router.delete(
  '/:id',
  requirePermission('permission/DELETE', ['ADMIN']),
  validator(deleteTopUpRequestSchema),
  deleteTopUpHandler,
);

router.get(
  '/:id',
  requirePermission('permission/READ', ['ADMIN']),
  validator(getTopUpRequestSchema),
  getTopUpHandler,
);

router.get(
  '/',
  requirePermission('permission/READ', ['ADMIN']),
  validator(listItemRequestSchema),
  listTopUpHandler,
);

export default router;
