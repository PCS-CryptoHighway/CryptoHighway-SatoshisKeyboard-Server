import { Router } from 'express';
import {
  createOrderHandler,
  getOrdersHandler,
  closeOrderHandler,
  editOrderHandler,
} from './order.controller';
import { validator } from '../../../core/middlewares/validator';
import { createOrderRequestSchema, editOrderRequestSchema } from './order.schema';

const router = Router();

//TODO: TESTLER YAZILACAK

/**
 * @openapi
 * /orders:
 *   post:
 *     summary: Leverage emri oluştur
 *     tags: [Leverage]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [coin, side, leverage, amount, type]
 *             properties:
 *               coin:
 *                 type: string
 *                 example: BTC
 *               side:
 *                 type: string
 *                 enum: [LONG, SHORT]
 *               leverage:
 *                 type: integer
 *                 minimum: 1
 *               amount:
 *                 type: number
 *               type:
 *                 type: string
 *                 enum: [MARKET, LIMIT]
 *               limitPrice:
 *                 type: number
 *     responses:
 *       201:
 *         description: Emir oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Kullanıcının leverage emirleri
 *     tags: [Leverage]
 *     responses:
 *       200:
 *         description: Emir listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/', validator(createOrderRequestSchema), createOrderHandler);
router.get('/', getOrdersHandler);

/**
 * @openapi
 * /orders/{id}/close:
 *   post:
 *     summary: Leverage emrini kapat
 *     tags: [Leverage]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Emir kapatıldı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/:id/close', closeOrderHandler);

/**
 * @openapi
 * /orders/{id}:
 *   put:
 *     summary: Leverage emrini güncelle
 *     tags: [Leverage]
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
 *               limitPrice:
 *                 type: number
 *               takeProfit:
 *                 type: number
 *               stopLoss:
 *                 type: number
 *     responses:
 *       200:
 *         description: Emir güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.put('/:id', validator(editOrderRequestSchema), editOrderHandler);

export default router;
