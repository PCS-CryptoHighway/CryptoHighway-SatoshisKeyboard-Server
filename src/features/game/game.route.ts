import { Router } from 'express';
import { requirePermission } from '../../core/middlewares/permission';
import { validator } from '../../core/middlewares/validator';
import {
  createGameHandler,
  deleteGameHandler,
  getGameHandler,
  getGameItemsHandler,
  listGameHandler,
  updateGameHander,
} from './game.controller';
import { createItemRequestSchema } from '../item/item.schema';
import {
  createGameRequestSchema,
  deleteGameRequestSchema,
  getGameRequestSchema,
  updateGameRequestSchema,
} from './game.schema';
import { listItemRequestSchema } from '../../core/types/schema';

const router = Router();

/**
 * Game Routes
 * POST   /            -> Oyun oluştur
 * PUT    /:id         -> Oyun güncelle
 * DELETE /:id         -> Oyun sil
 * GET    /:id         -> Oyun getir (includes destekler)
 * GET    /            -> Oyun listele
 * GET    /:id/items   -> Oyuna bağlı item'lar
 */

router.post('/', validator(createGameRequestSchema), createGameHandler);

router.put('/:id', validator(updateGameRequestSchema), updateGameHander);

router.delete('/:id', validator(deleteGameRequestSchema), deleteGameHandler);

router.get('/:id', validator(getGameRequestSchema), getGameHandler);

router.get('/', validator(listItemRequestSchema), listGameHandler);

router.get('/:id/items', validator(getGameRequestSchema), getGameItemsHandler);

export default router;
