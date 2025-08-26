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

router.post(
  '/',
  requirePermission('game/CREATE', ['ADMIN']),
  validator(createGameRequestSchema),
  createGameHandler,
);

router.put(
  '/:id',
  requirePermission('game/UPDATE', ['ADMIN']),
  validator(updateGameRequestSchema),
  updateGameHander,
);

router.delete(
  '/:id',
  requirePermission('game/DELETE', ['ADMIN']),
  validator(deleteGameRequestSchema),
  deleteGameHandler,
);

router.get(
  '/:id',
  requirePermission('game/READ', ['ADMIN', 'USER']),
  validator(getGameRequestSchema),
  getGameHandler,
);

router.get(
  '/',
  requirePermission('game/QUERY', ['ADMIN', 'USER']),
  validator(listItemRequestSchema),
  listGameHandler,
);

router.get(
  '/:id/items',
  requirePermission('game/GET_ITEMS', ['ADMIN']),
  validator(getGameRequestSchema),
  getGameItemsHandler,
);

export default router;
