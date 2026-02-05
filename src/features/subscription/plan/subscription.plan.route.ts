import { Router } from 'express';
import {
  createSubscriptionPlanHandler,
  getSubscriptionPlansHandler,
} from './subscription.plan.controller';
import { validator } from '../../../core/middlewares/validator';
import { createSubscriptionPlanRequestSchema } from './subscription.plan.schema';
import { requirePermission } from '../../../core/middlewares/permission';

const router = Router();

router.post(
  '/',
  requirePermission('subscriptionPlan/CREATE', ['ADMIN']),
  validator(createSubscriptionPlanRequestSchema),
  createSubscriptionPlanHandler,
);

router.get('/', getSubscriptionPlansHandler);

export default router;
