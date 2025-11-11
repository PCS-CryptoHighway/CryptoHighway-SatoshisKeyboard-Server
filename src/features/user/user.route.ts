import { Router } from 'express';
import {
  createUserHandler,
  deleteUserHandler,
  getUserHandler,
  getUserWalletHandler,
  listUsersHandler,
  updateUserHandler,
} from './user.controller';
import { validator } from '../../core/middlewares/validator';
import { createUserSchema, updateUserSchema } from './user.schema';
import storeRouter from './store/user.store.route';
import itemRouter from './item/user.item.route';
import notificationRouter from './notification/user.notification.route';

const router = Router();

router.post('/', validator(createUserSchema), createUserHandler);
router.get('/:id', getUserHandler);
router.put('/:id', validator(updateUserSchema), updateUserHandler);
router.delete('/:id', deleteUserHandler);
router.get('/:id/wallet', getUserWalletHandler);
router.get('/', listUsersHandler);
router.use('/:id/store', storeRouter);
router.use('/:id/items', itemRouter);
router.use('/:id/notifications', notificationRouter);

//TODO: change-email, change-password için endpointler

export default router;
