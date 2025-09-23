import { Router } from 'express';
import { validator } from '../../core/middlewares/validator';
import {
  createGameHandler,
  deleteGameHandler,
  getGameHandler,
  listGameHandler,
  updateGameHander,
} from './game.controller';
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
 */

router.post('/', validator(createGameRequestSchema), createGameHandler);

router.put('/:id', validator(updateGameRequestSchema), updateGameHander);

router.delete('/:id', validator(deleteGameRequestSchema), deleteGameHandler);

router.get('/:id', validator(getGameRequestSchema), getGameHandler);

router.get('/', validator(listItemRequestSchema), listGameHandler);

export default router;
