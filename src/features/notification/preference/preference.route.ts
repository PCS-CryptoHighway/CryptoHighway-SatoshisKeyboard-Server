import { validator } from '../../../core/middlewares/validator';
import { Router } from 'express';
import { createUserNotificationPreferenceRequestSchema } from './preference.schema';
import { createOrUpdateUserNotificationPreferenceHandler } from './preference.controller';
import { getUserNotificationPreferenceHandler } from './preference.controller';
import { requirePermission } from '../../../core/middlewares/permission';

const router = Router();

router.post(
  '/',
  validator(createUserNotificationPreferenceRequestSchema),
  requirePermission('notification/preference/CREATE', ['USER']),
  createOrUpdateUserNotificationPreferenceHandler,
);

router.get(
  '/',
  requirePermission('notification/preference/READ', ['USER']),
  getUserNotificationPreferenceHandler,
);

export default router;
