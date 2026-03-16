import { Router } from 'express';
import { getNotificationsDeliveryListHandler } from './delivery.controller';
import { requirePermission } from '../../../core/middlewares/permission';

const router = Router();

/**
 * @openapi
 * /notifications/deliveries:
 *   get:
 *     summary: Bildirim teslimatlarını listele (Admin)
 *     tags: [NotificationDelivery]
 *     responses:
 *       200:
 *         description: Teslimat listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get(
  '/',
  requirePermission('notification/delivery/READ', ['ADMIN']),
  getNotificationsDeliveryListHandler,
);

export default router;
