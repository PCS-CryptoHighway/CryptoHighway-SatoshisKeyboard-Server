import { Router } from 'express';
import {
  applySignalHandler,
  createSignalHandler,
  getCurrentSignalHandler,
  getSignalCardsHandler,
  getSignalHistoryHandler,
} from './signal.controller';
import { validator } from '../../core/middlewares/validator';
import { createSignalRequestSchema, getSignalHistoryRequestSchema } from './signal.schema';
import { requirePermission } from '../../core/middlewares/permission';

const router = Router();

/**
 * @openapi
 * /signals:
 *   post:
 *     summary: Sinyal oluştur (Admin)
 *     tags: [Signal]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [coin, direction, entryPrice]
 *             properties:
 *               coin:
 *                 type: string
 *               direction:
 *                 type: string
 *                 enum: [LONG, SHORT]
 *               entryPrice:
 *                 type: number
 *               targets:
 *                 type: array
 *                 items:
 *                   type: number
 *               stopLoss:
 *                 type: number
 *     responses:
 *       201:
 *         description: Sinyal oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post(
  '/',
  requirePermission('signal/CREATE', ['ADMIN']),
  validator(createSignalRequestSchema),
  createSignalHandler,
);

/**
 * @openapi
 * /signals/current:
 *   get:
 *     summary: Aktif sinyal
 *     tags: [Signal]
 *     responses:
 *       200:
 *         description: Aktif sinyal
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/current', getCurrentSignalHandler);

/**
 * @openapi
 * /signals/history:
 *   get:
 *     summary: Sinyal geçmişi
 *     tags: [Signal]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *     responses:
 *       200:
 *         description: Sinyal geçmişi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.get('/history', validator(getSignalHistoryRequestSchema), getSignalHistoryHandler);

/**
 * @openapi
 * /signals/cards:
 *   get:
 *     summary: Sinyal kartları
 *     tags: [Signal]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *     responses:
 *       200:
 *         description: Sinyal kartları
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/cards', validator(getSignalHistoryRequestSchema), getSignalCardsHandler);

/**
 * @openapi
 * /signals/apply:
 *   post:
 *     summary: Sinyale katıl
 *     tags: [Signal]
 *     responses:
 *       200:
 *         description: Sinyale katıldı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/apply', applySignalHandler);

export default router;

