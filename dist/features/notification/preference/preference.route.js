"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const validator_1 = require("../../../core/middlewares/validator");
const express_1 = require("express");
const preference_schema_1 = require("./preference.schema");
const preference_controller_1 = require("./preference.controller");
const preference_controller_2 = require("./preference.controller");
const permission_1 = require("../../../core/middlewares/permission");
const router = (0, express_1.Router)();
/**
 * @openapi
 * /notifications/preferences:
 *   post:
 *     summary: Bildirim tercihlerini güncelle
 *     tags: [NotificationPreference]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               push:
 *                 type: boolean
 *               email:
 *                 type: boolean
 *               sms:
 *                 type: boolean
 *     responses:
 *       200:
 *         description: Tercihler güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Bildirim tercihlerini getir
 *     tags: [NotificationPreference]
 *     responses:
 *       200:
 *         description: Bildirim tercihleri
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/', (0, validator_1.validator)(preference_schema_1.createUserNotificationPreferenceRequestSchema), (0, permission_1.requirePermission)('notification/preference/CREATE', ['USER']), preference_controller_1.createOrUpdateUserNotificationPreferenceHandler);
router.get('/', (0, permission_1.requirePermission)('notification/preference/READ', ['USER']), preference_controller_2.getUserNotificationPreferenceHandler);
exports.default = router;
//# sourceMappingURL=preference.route.js.map