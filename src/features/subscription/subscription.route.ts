import { Router } from 'express';
import subscriptionPlanRouter from './plan/subscription.plan.route';
import userSubscriptionRouter from './user-subscription/user-subscription.route';
import { validator } from '../../core/middlewares/validator';
import { appleWebhookSchema, googleWebhookSchema } from './subscription.schema';
import {
  handleAppleWebhookHandler,
  handleGoogleWebhookHandler,
  getActiveSubscriptionHandler,
  getUserSubscriptionsHandler,
} from './subscription.controller';
import { purchaseSubscriptionHandler } from './subscription-purchase.controller';
import { purchaseSubscriptionRequestSchema } from './subscription-purchase.schema';
import { restoreSubscriptionHandler } from './subscription-restore.controller';
import { restoreSubscriptionRequestSchema } from './subscription-restore.schema';
import { requirePermission } from '../../core/middlewares/permission';

const router = Router();
router.use('/plans', subscriptionPlanRouter);
router.use('/users', userSubscriptionRouter);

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
router.get('/active', getActiveSubscriptionHandler);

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
router.get('/', getUserSubscriptionsHandler);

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
router.post('/purchase', validator(purchaseSubscriptionRequestSchema), purchaseSubscriptionHandler);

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
router.post('/restore', validator(restoreSubscriptionRequestSchema), restoreSubscriptionHandler);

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
router.post('/apple', validator(appleWebhookSchema), handleAppleWebhookHandler);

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
router.post('/google', validator(googleWebhookSchema), handleGoogleWebhookHandler);

export default router;
