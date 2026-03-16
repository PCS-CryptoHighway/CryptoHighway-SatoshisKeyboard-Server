"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../../core/middlewares/validator");
const device_schema_1 = require("./device.schema");
const device_controller_1 = require("./device.controller");
const permission_1 = require("../../../core/middlewares/permission");
const router = (0, express_1.Router)();
/**
 * @openapi
 * /notifications/devices/register:
 *   post:
 *     summary: Cihaz token'ı kaydet
 *     tags: [NotificationDevice]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [token, platform]
 *             properties:
 *               token:
 *                 type: string
 *               platform:
 *                 type: string
 *                 enum: [IOS, ANDROID, WEB]
 *     responses:
 *       201:
 *         description: Token kaydedildi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/register', (0, validator_1.validator)(device_schema_1.createDeviceTokenSchema), (0, permission_1.requirePermission)('notification/device/CREATE', ['USER']), device_controller_1.createDeviceTokenHandler);
/**
 * @openapi
 * /notifications/devices:
 *   get:
 *     summary: Aktif cihaz tokenlarını listele
 *     tags: [NotificationDevice]
 *     responses:
 *       200:
 *         description: Cihaz listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/', (0, permission_1.requirePermission)('notification/device/READ', ['USER']), device_controller_1.getActiveDeviceTokensHandler);
/**
 * @openapi
 * /notifications/devices/{id}:
 *   delete:
 *     summary: Cihaz tokenını iptal et
 *     tags: [NotificationDevice]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Token iptal edildi
 */
router.delete('/:id', (0, permission_1.requirePermission)('notification/device/DELETE', ['USER']), device_controller_1.revokeDeviceTokenHandler);
exports.default = router;
//# sourceMappingURL=device.route.js.map