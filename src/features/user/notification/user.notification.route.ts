import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import { listItemRequestSchema } from '../../../core/types/schema';
import {
  getUserNotificationsHandler,
  markNotificationAsReadHandler,
  markAllNotificationsAsReadHandler,
  getUnreadNotificationCountHandler,
} from './user.notification.controller';
import { requirePermission } from '../../../core/middlewares/permission';

const router = Router({ mergeParams: true });

router.get(
  '/',
  validator(listItemRequestSchema),
  requirePermission('notification/user/READ', ['USER']),
  getUserNotificationsHandler,
);

router.post('/:id/read', markNotificationAsReadHandler);
router.post('/read', markAllNotificationsAsReadHandler);
router.get('/unread-count', getUnreadNotificationCountHandler);

export default router;
