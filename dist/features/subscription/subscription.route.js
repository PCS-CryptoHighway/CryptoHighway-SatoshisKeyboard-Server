"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const subscription_plan_route_1 = __importDefault(require("./plan/subscription.plan.route"));
const user_subscription_route_1 = __importDefault(require("./user-subscription/user-subscription.route"));
const validator_1 = require("../../core/middlewares/validator");
const subscription_schema_1 = require("./subscription.schema");
const subscription_controller_1 = require("./subscription.controller");
const subscription_purchase_controller_1 = require("./subscription-purchase.controller");
const subscription_purchase_schema_1 = require("./subscription-purchase.schema");
const subscription_restore_controller_1 = require("./subscription-restore.controller");
const subscription_restore_schema_1 = require("./subscription-restore.schema");
const router = (0, express_1.Router)();
router.use('/plans', subscription_plan_route_1.default);
router.use('/users', user_subscription_route_1.default);
// Kullanıcı abonelik endpoint'leri
/**
 * @openapi
 * /subscriptions/active:
 *   get:
 *     summary: Aktif aboneliği getir
 *     tags: [Subscription]
 *     responses:
 *       200:
 *         description: Aktif abonelik
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/active', subscription_controller_1.getActiveSubscriptionHandler);
/**
 * @openapi
 * /subscriptions:
 *   get:
 *     summary: Kullanıcının aboneliklerini getir
 *     tags: [Subscription]
 *     responses:
 *       200:
 *         description: Abonelik listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/', subscription_controller_1.getUserSubscriptionsHandler);
/**
 * @openapi
 * /subscriptions/purchase:
 *   post:
 *     summary: Abonelik satın al
 *     tags: [Subscription]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [planId, platform, receipt]
 *             properties:
 *               planId:
 *                 type: string
 *               platform:
 *                 type: string
 *                 enum: [ios, android]
 *               receipt:
 *                 type: string
 *     responses:
 *       200:
 *         description: Abonelik satın alındı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/purchase', (0, validator_1.validator)(subscription_purchase_schema_1.purchaseSubscriptionRequestSchema), subscription_purchase_controller_1.purchaseSubscriptionHandler);
/**
 * @openapi
 * /subscriptions/restore:
 *   post:
 *     summary: Aboneliği geri yükle
 *     tags: [Subscription]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [platform, receipt]
 *             properties:
 *               platform:
 *                 type: string
 *                 enum: [ios, android]
 *               receipt:
 *                 type: string
 *     responses:
 *       200:
 *         description: Abonelik geri yüklendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/restore', (0, validator_1.validator)(subscription_restore_schema_1.restoreSubscriptionRequestSchema), subscription_restore_controller_1.restoreSubscriptionHandler);
// Webhook'lar (Apple/Google'dan)
/**
 * @openapi
 * /subscriptions/apple:
 *   post:
 *     summary: Apple App Store webhook
 *     tags: [Subscription]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [signedPayload]
 *             properties:
 *               signedPayload:
 *                 type: string
 *     responses:
 *       200:
 *         description: Webhook işlendi
 */
router.post('/apple', (0, validator_1.validator)(subscription_schema_1.appleWebhookSchema), subscription_controller_1.handleAppleWebhookHandler);
/**
 * @openapi
 * /subscriptions/google:
 *   post:
 *     summary: Google Play webhook
 *     tags: [Subscription]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               message:
 *                 type: object
 *     responses:
 *       200:
 *         description: Webhook işlendi
 */
router.post('/google', (0, validator_1.validator)(subscription_schema_1.googleWebhookSchema), subscription_controller_1.handleGoogleWebhookHandler);
exports.default = router;
//# sourceMappingURL=subscription.route.js.map