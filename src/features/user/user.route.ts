import { Router } from 'express';
import {
  createUserHandler,
  deleteUserHandler,
  getUserHandler,
  getUserWalletHandler,
  getUserActiveSubscriptionHandler,
  getUserSubscriptionsHandler,
  listUsersHandler,
  updateUserHandler,
} from './user.controller';
import { validator } from '../../core/middlewares/validator';
import { createUserSchema, updateUserSchema } from './user.schema';
import storeRouter from './store/user.store.route';
import itemRouter from './item/user.item.route';
import notificationRouter from './notification/user.notification.route';
import { requirePermission } from '../../core/middlewares/permission';

const router = Router();

router.post('/', validator(createUserSchema), createUserHandler);
router.get('/:id', requirePermission('user/READ', ['USER']), getUserHandler);
router.put(
  '/:id',
  validator(updateUserSchema),
  requirePermission('user/UPDATE', ['USER']),
  updateUserHandler,
);
router.delete('/:id', requirePermission('user/DELETE', ['USER']), deleteUserHandler);
router.get('/:id/wallet', requirePermission('user/READ', ['USER']), getUserWalletHandler);
router.get(
  '/:id/subscriptions/active',
  requirePermission('user/READ', ['USER']),
  getUserActiveSubscriptionHandler,
);
router.get(
  '/:id/subscriptions',
  requirePermission('user/READ', ['USER']),
  getUserSubscriptionsHandler,
);
router.get('/', requirePermission('user/READ'), listUsersHandler);
router.use('/:id/store', requirePermission('user/READ', ['USER']), storeRouter);
router.use('/:id/items', requirePermission('user/READ', ['USER']), itemRouter);
router.use('/:id/notifications', requirePermission('user/READ', ['USER']), notificationRouter);

//TODO: change-email, change-password için endpointler

export default router;
