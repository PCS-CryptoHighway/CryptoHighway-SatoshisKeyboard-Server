import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import {
  createMarketOrderRequestSchema,
  cancelMarketOrderRequestSchema,
  getMarketQuoteRequestSchema,
  marketBuyRequestSchema,
  marketSellRequestSchema,
} from './market.deployment.schema';
import {
  createMarketOrderHandler,
  cancelMarketOrderHandler,
  marketBuyHandler,
  marketSellHandler,
  getMarketQuoteHandler,
  getMarketSnapshotHandler,
  listUserOrdersHandler,
} from './market.deployment.controller';
import { listItemRequestSchema, idParamSchema } from '../../../core/types/schema';

const router = Router();

// Deployments
/**
 * @openapi
 * /marketplace/deployments:
 *   post:
 *     summary: Limit deployment oluştur
 *     tags: [Marketplace]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [pairId, side, price, quantity]
 *             properties:
 *               pairId:
 *                 type: string
 *               side:
 *                 type: string
 *                 enum: [BUY, SELL]
 *               price:
 *                 type: number
 *               quantity:
 *                 description: >-
 *                   General pairs: positive integer. Coin pairs (KARAR 25): coin
 *                   amount as a DECIMAL STRING, at most 8 decimals ("0.5",
 *                   "83.59107247"); responses return coin amounts as strings.
 *                 oneOf:
 *                   - type: integer
 *                     minimum: 1
 *                   - type: string
 *                     pattern: '^\\d+(\\.\\d{1,8})?$'
 *     responses:
 *       201:
 *         description: Deployment oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Kullanıcının deployment listesi
 *     tags: [Marketplace]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *       - $ref: '#/components/parameters/CursorParam'
 *       - $ref: '#/components/parameters/LimitParam'
 *     responses:
 *       200:
 *         description: Deployment listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.post('/deployments', validator(createMarketOrderRequestSchema), createMarketOrderHandler);
router.get('/deployments', validator(listItemRequestSchema), listUserOrdersHandler);

/**
 * @openapi
 * /marketplace/deployments/{id}:
 *   delete:
 *     summary: Deployment iptal et
 *     tags: [Marketplace]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Deployment iptal edildi
 */
router.delete('/deployments/:id', validator(cancelMarketOrderRequestSchema), cancelMarketOrderHandler);

// Market (instant buy/sell)
/**
 * @openapi
 * /marketplace/market/buy:
 *   post:
 *     summary: Piyasa fiyatından al
 *     tags: [Marketplace]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [pairId, quantity]
 *             properties:
 *               pairId:
 *                 type: string
 *               quantity:
 *                 description: >-
 *                   General pairs: positive integer. Coin pairs (KARAR 25): coin
 *                   amount as a DECIMAL STRING, at most 8 decimals ("0.5",
 *                   "83.59107247"); responses return coin amounts as strings.
 *                 oneOf:
 *                   - type: integer
 *                     minimum: 1
 *                   - type: string
 *                     pattern: '^\\d+(\\.\\d{1,8})?$'
 *     responses:
 *       200:
 *         description: Alım işlemi tamamlandı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/market/buy', validator(marketBuyRequestSchema), marketBuyHandler);

/**
 * @openapi
 * /marketplace/market/sell:
 *   post:
 *     summary: Piyasa fiyatından sat
 *     tags: [Marketplace]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [pairId, quantity]
 *             properties:
 *               pairId:
 *                 type: string
 *               quantity:
 *                 description: >-
 *                   General pairs: positive integer. Coin pairs (KARAR 25): coin
 *                   amount as a DECIMAL STRING, at most 8 decimals ("0.5",
 *                   "83.59107247"); responses return coin amounts as strings.
 *                 oneOf:
 *                   - type: integer
 *                     minimum: 1
 *                   - type: string
 *                     pattern: '^\\d+(\\.\\d{1,8})?$'
 *     responses:
 *       200:
 *         description: Satış işlemi tamamlandı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/market/sell', validator(marketSellRequestSchema), marketSellHandler);

/**
 * @openapi
 * /marketplace/market/quote:
 *   get:
 *     summary: Piyasa fiyat teklifi al
 *     tags: [Marketplace]
 *     parameters:
 *       - in: query
 *         name: pairId
 *         required: true
 *         schema:
 *           type: string
 *       - in: query
 *         name: side
 *         required: true
 *         schema:
 *           type: string
 *           enum: [BUY, SELL]
 *       - in: query
 *         name: quantity
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Fiyat teklifi
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   properties:
 *                     price:
 *                       type: number
 *                     total:
 *                       type: number
 *                     fees:
 *                       type: number
 */
router.get('/market/quote', validator(getMarketQuoteRequestSchema), getMarketQuoteHandler);

// Snapshot (UI polling)
/**
 * @openapi
 * /marketplace/snapshot/{id}:
 *   get:
 *     summary: Emir defteri anlık görüntüsü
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
 *         description: Emir defteri
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   properties:
 *                     bids:
 *                       type: array
 *                       items:
 *                         type: object
 *                     asks:
 *                       type: array
 *                       items:
 *                         type: object
 */
router.get('/snapshot/:id', validator(idParamSchema), getMarketSnapshotHandler);

export default router;
