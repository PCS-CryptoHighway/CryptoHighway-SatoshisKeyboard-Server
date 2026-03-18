"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const delivery_controller_1 = require("./delivery.controller");
const permission_1 = require("../../../core/middlewares/permission");
const router = (0, express_1.Router)();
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
router.get('/', (0, permission_1.requirePermission)('notification/delivery/READ', ['ADMIN']), delivery_controller_1.getNotificationsDeliveryListHandler);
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
router.delete('/', (0, permission_1.requirePermission)('notification/delivery/DELETE', ['USER', 'ADMIN']), delivery_controller_1.deleteAllNotificationsHandler);
exports.default = router;
//# sourceMappingURL=delivery.route.js.map