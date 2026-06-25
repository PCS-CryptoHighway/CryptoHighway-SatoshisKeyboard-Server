import { Router } from 'express';
import subscriptionPlanRouter from './plan/subscription.plan.route';
import userSubscriptionRouter from './user-subscription/user-subscription.route';
import { validator } from '../../core/middlewares/validator';
import {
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

// Webhook'lar (Apple/Google) artık `subscription.webhook.route.ts`'te ve app.ts'te
// `authenticator`'dan ÖNCE (public) mount edilir: S2S çağrılar Firebase token
// taşımaz, auth arkasında 401 alıp ölü kalıyorlardı (audit CRITICAL fix).

export default router;
