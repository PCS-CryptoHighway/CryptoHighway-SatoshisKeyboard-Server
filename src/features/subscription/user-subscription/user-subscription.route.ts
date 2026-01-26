import { Router } from 'express';
import {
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

// Kullanıcıyı abone et (Admin)
router.post(
  '/',
  requirePermission('subscription/CREATE', ['ADMIN']),
  validator(createUserSubscriptionRequestSchema),
  createUserSubscriptionHandler,
);

// Aboneliği güncelle (Admin)
router.put(
  '/:id',
  requirePermission('subscription/UPDATE', ['ADMIN']),
  validator(updateUserSubscriptionRequestSchema),
  updateUserSubscriptionHandler,
);

// Aboneliği iptal et (Admin)
router.post(
  '/:id/cancel',
  requirePermission('subscription/UPDATE', ['ADMIN']),
  cancelUserSubscriptionHandler,
);

export default router;

