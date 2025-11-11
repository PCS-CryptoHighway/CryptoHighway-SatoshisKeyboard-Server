import { Router } from 'express';
import { getNotificationsDeliveryListHandler } from './delivery.controller';
import { requirePermission } from '../../../core/middlewares/permission';

const router = Router();

router.get(
  '/',
  requirePermission('notification/delivery/READ', ['ADMIN']),
  getNotificationsDeliveryListHandler,
);

export default router;
