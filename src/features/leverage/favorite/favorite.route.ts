import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import { addFavoriteCoinRequestSchema } from './favorite.schema';
import {
  addFavoriteCoinHandler,
  getFavoriteCoinsHandler,
  removeFavoriteCoinHandler,
} from './favorite.controller';

const router = Router();

//TODO: TESTLER YAZILACAK
router.post('/', validator(addFavoriteCoinRequestSchema), addFavoriteCoinHandler);
router.get('/', getFavoriteCoinsHandler);
router.delete('/:coin', removeFavoriteCoinHandler);

export default router;
