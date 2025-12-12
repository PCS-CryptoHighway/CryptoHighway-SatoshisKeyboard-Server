import { Router } from 'express';
import {
  getUserGameItemsHandler,
  getUserItemByIdHandler,
  getUserItemsHandler,
} from './user.item.controller';
import { listItemRequestSchema } from '../../../core/types/schema';
import { validator } from '../../../core/middlewares/validator';

const router = Router({ mergeParams: true });

router.get('/', validator(listItemRequestSchema), getUserItemsHandler);
router.get('/game/:gameSlug', getUserGameItemsHandler);
router.get('/:userItemId', getUserItemByIdHandler);

export default router;
