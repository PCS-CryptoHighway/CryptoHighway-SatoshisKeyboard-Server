import { Router } from 'express';
import {
  listUserSubscriptionsHandler,
  createUserSubscriptionHandler,
  updateUserSubscriptionHandler,
  cancelUserSubscriptionHandler,
} from './user-subscription.controller';
import { validator } from '../../../core/middlewares/validator';
import {
  createUserSubscriptionRequestSchema,
  updateUserSubscriptionRequestSchema,
} from './user-subscription.schema';
import { requirePermission } from '../../../core/middlewares/permission';

const router = Router();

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
router.get(
  '/',
  requirePermission('subscription/READ', ['ADMIN']),
  listUserSubscriptionsHandler,
);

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
router.post(
  '/',
  requirePermission('subscription/CREATE', ['ADMIN']),
  validator(createUserSubscriptionRequestSchema),
  createUserSubscriptionHandler,
);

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
router.put(
  '/:id',
  requirePermission('subscription/UPDATE', ['ADMIN']),
  validator(updateUserSubscriptionRequestSchema),
  updateUserSubscriptionHandler,
);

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
router.post(
  '/:id/cancel',
  requirePermission('subscription/UPDATE', ['ADMIN']),
  cancelUserSubscriptionHandler,
);

export default router;

