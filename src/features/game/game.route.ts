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
import { requirePermission } from '../../core/middlewares/permission';

const router = Router();

/**
 * Game Routes
 * POST   /            -> Oyun oluştur
 * PUT    /:id         -> Oyun güncelle
 * DELETE /:id         -> Oyun sil
 * GET    /:id         -> Oyun getir (includes destekler)
 * GET    /            -> Oyun listele
 */

router.post(
  '/',
  validator(createGameRequestSchema),
  requirePermission('game/CREATE', ['ADMIN']),
  createGameHandler,
);

router.put(
  '/:id',
  validator(updateGameRequestSchema),
  requirePermission('game/UPDATE', ['ADMIN']),
  updateGameHander,
);

router.delete(
  '/:id',
  validator(deleteGameRequestSchema),
  requirePermission('game/DELETE', ['ADMIN']),
  deleteGameHandler,
);

router.get(
  '/:id',
  validator(getGameRequestSchema),
  requirePermission('game/READ', ['USER']),
  getGameHandler,
);

router.get(
  '/',
  validator(listItemRequestSchema),
  requirePermission('game/QUERY', ['USER']),
  listGameHandler,
);

export default router;
