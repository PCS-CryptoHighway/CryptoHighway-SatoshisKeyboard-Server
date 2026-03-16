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

/**
 * @openapi
 * /users/{id}/notifications:
 *   get:
 *     summary: Kullanıcının bildirimleri
 *     tags: [UserNotification]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *       - $ref: '#/components/parameters/CursorParam'
 *       - $ref: '#/components/parameters/LimitParam'
 *     responses:
 *       200:
 *         description: Bildirim listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.get(
  '/',
  validator(listItemRequestSchema),
  requirePermission('notification/user/READ', ['USER']),
  getUserNotificationsHandler,
);

/**
 * @openapi
 * /users/{id}/notifications/{notifId}/read:
 *   post:
 *     summary: Bildirimi okundu işaretle
 *     tags: [UserNotification]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: notifId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Bildirim okundu olarak işaretlendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/:id/read', markNotificationAsReadHandler);

/**
 * @openapi
 * /users/{id}/notifications/read:
 *   post:
 *     summary: Tüm bildirimleri okundu işaretle
 *     tags: [UserNotification]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Tüm bildirimler okundu
 */
router.post('/read', markAllNotificationsAsReadHandler);

/**
 * @openapi
 * /users/{id}/notifications/unread-count:
 *   get:
 *     summary: Okunmamış bildirim sayısı
 *     tags: [UserNotification]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Okunmamış bildirim sayısı
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   properties:
 *                     count:
 *                       type: integer
 */
router.get('/unread-count', getUnreadNotificationCountHandler);

export default router;
