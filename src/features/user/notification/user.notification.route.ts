import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import { listItemRequestSchema } from '../../../core/types/schema';
import { getUserNotificationsHandler } from './user.notification.controller';
import { requirePermission } from '../../../core/middlewares/permission';

const router = Router({ mergeParams: true });

router.get(
  '/',
  validator(listItemRequestSchema),
  requirePermission('notification/user/READ', ['USER']),
  getUserNotificationsHandler,
);

export default router;
