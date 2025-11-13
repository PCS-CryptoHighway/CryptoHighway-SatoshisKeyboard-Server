import { Router } from 'express';
import subscriptionPlanRouter from './plan/subscription.plan.route';
import { validator } from '../../core/middlewares/validator';
import { appleWebhookSchema, googleWebhookSchema } from './subscription.schema';
import { handleAppleWebhookHandler, handleGoogleWebhookHandler } from './subscription.controller';

const router = Router();
router.use('/plans', subscriptionPlanRouter);
router.post('/apple', validator(appleWebhookSchema), handleAppleWebhookHandler);

router.post('/google', validator(googleWebhookSchema), handleGoogleWebhookHandler);

export default router;
