import { Router } from 'express';
import { createSubscriptionPlanHandler } from './subscription.plan.controller';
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

export default router;
