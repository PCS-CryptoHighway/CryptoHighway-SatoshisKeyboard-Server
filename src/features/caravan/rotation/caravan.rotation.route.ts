import { Router } from 'express';
import { requirePermission } from '../../../core/middlewares/permission';
import { validator } from '../../../core/middlewares/validator';
import { listItemRequestSchema } from '../../../core/types/schema';
import {
  createRotationRequestSchema,
  deleteRotationRequestSchema,
  getRotationRequestSchema,
  updateRotationRequestSchema,
} from './caravan.rotation.schema';
import {
  createRotationHandler,
  deleteRotationHandler,
  getCurrentRotationHandler,
  getRotationHandler,
  listRotationHandler,
  updateRotationHandler,
} from './caravan.rotation.controller';

const router = Router();

router.post(
  '/',
  requirePermission('rotation/CREATE', ['ADMIN']),
  validator(createRotationRequestSchema),
  createRotationHandler,
);
router.put(
  '/:id',
  requirePermission('rotation/UPDATE', ['ADMIN']),
  validator(updateRotationRequestSchema),
  updateRotationHandler,
);
router.delete(
  '/:id',
  requirePermission('rotation/DELETE', ['ADMIN']),
  validator(deleteRotationRequestSchema),
  deleteRotationHandler,
);
router.get(
  '/:id',
  requirePermission('rotation/READ', ['ADMIN']),
  validator(getRotationRequestSchema),
  getRotationHandler,
);
router.get(
  '/',
  requirePermission('rotation/CREATE', ['ADMIN']),
  validator(listItemRequestSchema),
  listRotationHandler,
);
router.get(
  '/current',
  requirePermission('rotation/GET_CURRENT', ['USER', 'ADMIN']),
  getCurrentRotationHandler,
);

export default router;
