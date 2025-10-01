import { Router } from 'express';
import {
  createUserHandler,
  deleteUserHandler,
  getUserHandler,
  getUserItemsHandler,
  getUserWalletHandler,
  listUsersHandler,
  updateUserHandler,
} from './user.controller';
import { validator } from '../../core/middlewares/validator';
import { createUserSchema, updateUserSchema } from './user.schema';
import { listItemRequestSchema } from '../../core/types/schema';
import storeRouter from './store/user.store.route';

const router = Router();

router.post('/', validator(createUserSchema), createUserHandler);
router.get('/:id', getUserHandler);
router.put('/:id', validator(updateUserSchema), updateUserHandler);
router.delete('/:id', deleteUserHandler);
router.get('/:id/items', validator(listItemRequestSchema), getUserItemsHandler);
router.get('/:id/wallet', getUserWalletHandler);
router.get('/', listUsersHandler);
router.use('/:id/store', storeRouter);

//TODO: change-email, change-password için endpointler, wallet için post ve get endpointleri

export default router;
