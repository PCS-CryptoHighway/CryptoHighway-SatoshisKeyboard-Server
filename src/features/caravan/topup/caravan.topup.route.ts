import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import { requirePermission } from '../../../core/middlewares/permission';
import {
  createTopUpRequestSchema,
  deleteTopUpRequestSchema,
  getTopUpRequestSchema,
  updateTopUpRequestSchema,
} from './caravan.topup.schema';
import {
  createTopUpHandler,
  updateTopUpHandler,
  deleteTopUpHandler,
  getTopUpHandler,
  listTopUpHandler,
} from './caravan.topup.controller';
import { listItemRequestSchema } from '../../../core/types/schema';

const router = Router();

/**
 * Caravan TopUp Routes
 * POST   /      -> TopUp oluştur
 * PUT    /:id   -> TopUp güncelle
 * DELETE /:id   -> TopUp sil
 * GET    /:id   -> TopUp getir
 * GET    /      -> TopUp listele
 */

/**
 * @openapi
 * /caravan/topups:
 *   post:
 *     summary: Caravan top-up oluştur
 *     tags: [Caravan]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [caravanItemId, amount, price]
 *             properties:
 *               caravanItemId:
 *                 type: string
 *               amount:
 *                 type: integer
 *               price:
 *                 type: number
 *     responses:
 *       201:
 *         description: Top-up oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Top-up listesi
 *     tags: [Caravan]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *     responses:
 *       200:
 *         description: Top-up listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.post('/', validator(createTopUpRequestSchema), createTopUpHandler);

/**
 * @openapi
 * /caravan/topups/{id}:
 *   put:
 *     summary: Top-up güncelle
 *     tags: [Caravan]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               amount:
 *                 type: integer
 *               price:
 *                 type: number
 *     responses:
 *       200:
 *         description: Güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   delete:
 *     summary: Top-up sil
 *     tags: [Caravan]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Silindi
 *   get:
 *     summary: Top-up getir
 *     tags: [Caravan]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Top-up detayı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.put('/:id', validator(updateTopUpRequestSchema), updateTopUpHandler);

router.delete('/:id', validator(deleteTopUpRequestSchema), deleteTopUpHandler);

router.get('/:id', validator(getTopUpRequestSchema), getTopUpHandler);

router.get('/', validator(listItemRequestSchema), listTopUpHandler);

export default router;
