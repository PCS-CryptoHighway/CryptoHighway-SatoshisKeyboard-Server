import { Router } from 'express';
import {
  createSubscriptionPlanHandler,
  getSubscriptionPlansHandler,
} from './subscription.plan.controller';
import { validator } from '../../../core/middlewares/validator';
import { createSubscriptionPlanRequestSchema } from './subscription.plan.schema';
import { requirePermission } from '../../../core/middlewares/permission';

const router = Router();

/**
 * @openapi
 * /subscriptions/plans:
 *   post:
 *     summary: Abonelik planı oluştur (Admin)
 *     tags: [SubscriptionPlan]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, price, interval]
 *             properties:
 *               name:
 *                 type: string
 *               price:
 *                 type: number
 *               interval:
 *                 type: string
 *                 enum: [monthly, yearly]
 *               features:
 *                 type: array
 *                 items:
 *                   type: string
 *     responses:
 *       201:
 *         description: Plan oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Abonelik planlarını listele
 *     tags: [SubscriptionPlan]
 *     responses:
 *       200:
 *         description: Plan listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post(
  '/',
  requirePermission('subscriptionPlan/CREATE', ['ADMIN']),
  validator(createSubscriptionPlanRequestSchema),
  createSubscriptionPlanHandler,
);

router.get('/', getSubscriptionPlansHandler);

export default router;
