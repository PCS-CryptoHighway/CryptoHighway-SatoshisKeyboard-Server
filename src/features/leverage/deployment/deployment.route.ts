import { Router } from 'express';
import {
  createOrderHandler,
  getOrdersHandler,
  closeOrderHandler,
  editOrderHandler,
} from './deployment.controller';
import { validator } from '../../../core/middlewares/validator';
import { createOrderRequestSchema } from './deployment.schema';

const router = Router();

//TODO: TESTLER YAZILACAK

/**
 * @openapi
 * /processing-queue:
 *   post:
 *     summary: Deployment oluştur
 *     tags: [Leverage]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [coin, side, powerMultiplier, amount, type]
 *             properties:
 *               coin:
 *                 type: string
 *                 example: BTC
 *               side:
 *                 type: string
 *                 enum: [ATTACK, REINFORCE]
 *               powerMultiplier:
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
 *         description: Deployment oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Kullanıcının deployment listesi
 *     tags: [Leverage]
 *     responses:
 *       200:
 *         description: Deployment listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/', validator(createOrderRequestSchema), createOrderHandler);
router.get('/', getOrdersHandler);

/**
 * @openapi
 * /processing-queue/{id}/close:
 *   post:
 *     summary: Deployment kapat
 *     tags: [Leverage]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Deployment kapatıldı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/:id/close', closeOrderHandler);

/**
 * @openapi
 * /processing-queue/{id}:
 *   put:
 *     summary: Deployment güncelle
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
 *     responses:
 *       200:
 *         description: Deployment güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.put('/:id', editOrderHandler);

export default router;
