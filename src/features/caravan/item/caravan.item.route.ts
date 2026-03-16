import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import {
  createCaravanItemRequestSchema,
  updateCaravanItemRequestSchema,
} from './caravan.item.schema';
import {
  createCaravanItemHandler,
  deleteCaravanItemHandler,
  getActiveCaravanItemsHandler,
  getAllCaravanItemsHandler,
  getCaravanItemByIdHandler,
  updateCaravanItemHandler,
} from './caravan.item.controller';
import './caravan.item.rules';
import { listItemRequestSchema } from '../../../core/types/schema';

const router = Router();

/**
 * @openapi
 * /caravan/items:
 *   post:
 *     summary: Caravan item oluştur
 *     tags: [Caravan]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [itemId, price, stock]
 *             properties:
 *               itemId:
 *                 type: string
 *               price:
 *                 type: number
 *               stock:
 *                 type: integer
 *               startDate:
 *                 type: string
 *                 format: date-time
 *               endDate:
 *                 type: string
 *                 format: date-time
 *     responses:
 *       201:
 *         description: Caravan item oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Tüm caravan itemları listele
 *     tags: [Caravan]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *     responses:
 *       200:
 *         description: Caravan item listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.post('/', validator(createCaravanItemRequestSchema), createCaravanItemHandler);

/**
 * @openapi
 * /caravan/items/current:
 *   get:
 *     summary: Aktif caravan itemları
 *     tags: [Caravan]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *     responses:
 *       200:
 *         description: Aktif caravan item listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.get('/current', validator(listItemRequestSchema), getActiveCaravanItemsHandler);

/**
 * @openapi
 * /caravan/items/{id}:
 *   put:
 *     summary: Caravan item güncelle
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
 *               price:
 *                 type: number
 *               stock:
 *                 type: integer
 *               endDate:
 *                 type: string
 *                 format: date-time
 *     responses:
 *       200:
 *         description: Güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Caravan item getir
 *     tags: [Caravan]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Caravan item detayı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   delete:
 *     summary: Caravan item sil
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
 */
router.put('/:id', validator(updateCaravanItemRequestSchema), updateCaravanItemHandler);
router.get('/:id', getCaravanItemByIdHandler);
router.delete('/:id', deleteCaravanItemHandler);
router.get('/', validator(listItemRequestSchema), getAllCaravanItemsHandler);

export default router;
