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
/**
 * @openapi
 * /favorites:
 *   post:
 *     summary: Favori coin ekle
 *     tags: [Leverage]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [coin]
 *             properties:
 *               coin:
 *                 type: string
 *                 example: BTC
 *     responses:
 *       201:
 *         description: Favori eklendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Favori coinleri listele
 *     tags: [Leverage]
 *     responses:
 *       200:
 *         description: Favori coin listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/', validator(addFavoriteCoinRequestSchema), addFavoriteCoinHandler);
router.get('/', getFavoriteCoinsHandler);

/**
 * @openapi
 * /favorites/{coin}:
 *   delete:
 *     summary: Favori coin kaldır
 *     tags: [Leverage]
 *     parameters:
 *       - in: path
 *         name: coin
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Favori kaldırıldı
 */
router.delete('/:coin', removeFavoriteCoinHandler);

export default router;
