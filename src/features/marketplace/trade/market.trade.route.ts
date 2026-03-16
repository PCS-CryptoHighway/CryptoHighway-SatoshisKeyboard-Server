import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import {
  listMarketTradesHandler,
  listUserTradesHandler,
  getOHLCDataHandler,
} from './market.trade.controller';
import { listItemRequestSchema, idParamSchema } from '../../../core/types/schema';

const router = Router();

// Public trade history
/**
 * @openapi
 * /marketplace/trades:
 *   get:
 *     summary: Pazar işlem geçmişi
 *     tags: [Marketplace]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *       - $ref: '#/components/parameters/CursorParam'
 *       - $ref: '#/components/parameters/LimitParam'
 *     responses:
 *       200:
 *         description: İşlem listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.get('/', validator(listItemRequestSchema), listMarketTradesHandler);

// User's own trade history
/**
 * @openapi
 * /marketplace/trades/me:
 *   get:
 *     summary: Kullanıcının işlem geçmişi
 *     tags: [Marketplace]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *     responses:
 *       200:
 *         description: Kullanıcı işlem listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.get('/me', validator(listItemRequestSchema), listUserTradesHandler);

// OHLC chart data
/**
 * @openapi
 * /marketplace/trades/ohlc/{id}:
 *   get:
 *     summary: OHLC grafik verisi
 *     tags: [Marketplace]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Pair ID
 *     responses:
 *       200:
 *         description: OHLC verisi
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       open:
 *                         type: number
 *                       high:
 *                         type: number
 *                       low:
 *                         type: number
 *                       close:
 *                         type: number
 *                       timestamp:
 *                         type: string
 *                         format: date-time
 */
router.get('/ohlc/:id', validator(idParamSchema), getOHLCDataHandler);

export default router;
