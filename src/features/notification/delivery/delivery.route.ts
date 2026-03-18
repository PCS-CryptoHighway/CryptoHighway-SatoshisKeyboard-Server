import { Router } from 'express';
import { getNotificationsDeliveryListHandler, deleteAllNotificationsHandler } from './delivery.controller';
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

/**
 * @openapi
 * /notifications/deliveries:
 *   delete:
 *     summary: Kullanıcının tüm bildirimlerini sil
 *     tags: [NotificationDelivery]
 *     responses:
 *       200:
 *         description: Silinen bildirim sayısı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.delete(
  '/',
  requirePermission('notification/delivery/DELETE', ['USER', 'ADMIN']),
  deleteAllNotificationsHandler,
);

export default router;
