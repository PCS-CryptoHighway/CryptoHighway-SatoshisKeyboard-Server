"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../../core/middlewares/validator");
const schema_1 = require("../../../core/types/schema");
const user_notification_controller_1 = require("./user.notification.controller");
const permission_1 = require("../../../core/middlewares/permission");
const router = (0, express_1.Router)({ mergeParams: true });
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
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), (0, permission_1.requirePermission)('notification/user/READ', ['USER']), user_notification_controller_1.getUserNotificationsHandler);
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
router.post('/:id/read', user_notification_controller_1.markNotificationAsReadHandler);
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
router.post('/read', user_notification_controller_1.markAllNotificationsAsReadHandler);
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
router.get('/unread-count', user_notification_controller_1.getUnreadNotificationCountHandler);
exports.default = router;
//# sourceMappingURL=user.notification.route.js.map