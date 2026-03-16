"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../../core/middlewares/validator");
const market_order_schema_1 = require("./market.order.schema");
const market_order_controller_1 = require("./market.order.controller");
const schema_1 = require("../../../core/types/schema");
const router = (0, express_1.Router)();
// Orders
/**
 * @openapi
 * /marketplace/orders:
 *   post:
 *     summary: Limit emir oluştur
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
 *                 type: integer
 *     responses:
 *       201:
 *         description: Emir oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Kullanıcının emirlerini listele
 *     tags: [Marketplace]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *       - $ref: '#/components/parameters/CursorParam'
 *       - $ref: '#/components/parameters/LimitParam'
 *     responses:
 *       200:
 *         description: Emir listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.post('/orders', (0, validator_1.validator)(market_order_schema_1.createMarketOrderRequestSchema), market_order_controller_1.createMarketOrderHandler);
router.get('/orders', (0, validator_1.validator)(schema_1.listItemRequestSchema), market_order_controller_1.listUserOrdersHandler);
/**
 * @openapi
 * /marketplace/orders/{id}:
 *   delete:
 *     summary: Emir iptal et
 *     tags: [Marketplace]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Emir iptal edildi
 */
router.delete('/orders/:id', (0, validator_1.validator)(market_order_schema_1.cancelMarketOrderRequestSchema), market_order_controller_1.cancelMarketOrderHandler);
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
 *                 type: integer
 *     responses:
 *       200:
 *         description: Alım işlemi tamamlandı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/market/buy', (0, validator_1.validator)(market_order_schema_1.marketBuyRequestSchema), market_order_controller_1.marketBuyHandler);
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
 *                 type: integer
 *     responses:
 *       200:
 *         description: Satış işlemi tamamlandı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/market/sell', (0, validator_1.validator)(market_order_schema_1.marketSellRequestSchema), market_order_controller_1.marketSellHandler);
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
router.get('/market/quote', (0, validator_1.validator)(market_order_schema_1.getMarketQuoteRequestSchema), market_order_controller_1.getMarketQuoteHandler);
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
router.get('/snapshot/:id', (0, validator_1.validator)(schema_1.idParamSchema), market_order_controller_1.getMarketSnapshotHandler);
exports.default = router;
//# sourceMappingURL=market.order.route.js.map