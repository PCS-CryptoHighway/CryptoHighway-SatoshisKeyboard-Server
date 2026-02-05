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
router.get('/active', getActiveSubscriptionHandler);
router.get('/', getUserSubscriptionsHandler);

router.post('/purchase', validator(purchaseSubscriptionRequestSchema), purchaseSubscriptionHandler);
router.post('/restore', validator(restoreSubscriptionRequestSchema), restoreSubscriptionHandler);

// Webhook'lar (Apple/Google'dan)
router.post('/apple', validator(appleWebhookSchema), handleAppleWebhookHandler);
router.post('/google', validator(googleWebhookSchema), handleGoogleWebhookHandler);

export default router;
