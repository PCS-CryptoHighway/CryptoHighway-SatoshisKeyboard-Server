import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import { createDeviceTokenSchema } from './device.schema';
import {
  createDeviceTokenHandler,
  getActiveDeviceTokensHandler,
  revokeDeviceTokenHandler,
} from './device.controller';
import { requirePermission } from '../../../core/middlewares/permission';

const router = Router();

router.post(
  '/register',
  validator(createDeviceTokenSchema),
  requirePermission('notification/device/CREATE', ['USER']),
  createDeviceTokenHandler,
);
router.get(
  '/',
  requirePermission('notification/device/READ', ['USER']),
  getActiveDeviceTokensHandler,
);
router.delete(
  '/:id',
  requirePermission('notification/device/DELETE', ['USER']),
  revokeDeviceTokenHandler,
);

export default router;
