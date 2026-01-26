import { Router } from 'express';
import {
  getUserGameItemsHandler,
  getUserItemByItemIdHandler,
  getUserItemsHandler,
  getEquippedGameItemsHandler,
  equipUserItemHandler,
  unequipUserItemHandler,
} from './user.item.controller';
import { listItemRequestSchema } from '../../../core/types/schema';
import { validator } from '../../../core/middlewares/validator';

const router = Router({ mergeParams: true });

router.get('/', validator(listItemRequestSchema), getUserItemsHandler);
router.get('/game/:gameSlug', getUserGameItemsHandler);
router.get('/equipped/:gameSlug', getEquippedGameItemsHandler);
router.post('/equip', equipUserItemHandler);
router.delete('/equip/:gameSlug/:slot', unequipUserItemHandler);
router.get('/:itemId', getUserItemByItemIdHandler);

export default router;

