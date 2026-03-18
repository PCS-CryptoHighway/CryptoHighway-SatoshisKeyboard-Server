"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const user_subscription_controller_1 = require("./user-subscription.controller");
const validator_1 = require("../../../core/middlewares/validator");
const user_subscription_schema_1 = require("./user-subscription.schema");
const permission_1 = require("../../../core/middlewares/permission");
const router = (0, express_1.Router)();
// Tüm abonelikleri listele (Admin)
/**
 * @openapi
 * /subscriptions/users:
 *   get:
 *     summary: Tüm kullanıcı aboneliklerini listele (Admin)
 *     tags: [UserSubscription]
 *     parameters:
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Kullanıcı adı veya email ile filtrele
 *     responses:
 *       200:
 *         description: Abonelik listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/', (0, permission_1.requirePermission)('subscription/READ', ['ADMIN']), user_subscription_controller_1.listUserSubscriptionsHandler);
// Kullanıcıyı abone et (Admin)
/**
 * @openapi
 * /subscriptions/users:
 *   post:
 *     summary: Kullanıcı aboneliği oluştur (Admin)
 *     tags: [UserSubscription]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId, planId]
 *             properties:
 *               userId:
 *                 type: string
 *               planId:
 *                 type: string
 *               startDate:
 *                 type: string
 *                 format: date-time
 *               endDate:
 *                 type: string
 *                 format: date-time
 *     responses:
 *       201:
 *         description: Abonelik oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/', (0, permission_1.requirePermission)('subscription/CREATE', ['ADMIN']), (0, validator_1.validator)(user_subscription_schema_1.createUserSubscriptionRequestSchema), user_subscription_controller_1.createUserSubscriptionHandler);
// Aboneliği güncelle (Admin)
/**
 * @openapi
 * /subscriptions/users/{id}:
 *   put:
 *     summary: Kullanıcı aboneliği güncelle (Admin)
 *     tags: [UserSubscription]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               planId:
 *                 type: string
 *               endDate:
 *                 type: string
 *                 format: date-time
 *               status:
 *                 type: string
 *     responses:
 *       200:
 *         description: Güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.put('/:id', (0, permission_1.requirePermission)('subscription/UPDATE', ['ADMIN']), (0, validator_1.validator)(user_subscription_schema_1.updateUserSubscriptionRequestSchema), user_subscription_controller_1.updateUserSubscriptionHandler);
// Aboneliği iptal et (Admin)
/**
 * @openapi
 * /subscriptions/users/{id}/cancel:
 *   post:
 *     summary: Kullanıcı aboneliğini iptal et (Admin)
 *     tags: [UserSubscription]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Abonelik iptal edildi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/:id/cancel', (0, permission_1.requirePermission)('subscription/UPDATE', ['ADMIN']), user_subscription_controller_1.cancelUserSubscriptionHandler);
exports.default = router;
//# sourceMappingURL=user-subscription.route.js.map