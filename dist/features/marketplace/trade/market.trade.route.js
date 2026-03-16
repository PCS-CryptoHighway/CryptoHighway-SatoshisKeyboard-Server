"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../../core/middlewares/validator");
const market_trade_controller_1 = require("./market.trade.controller");
const schema_1 = require("../../../core/types/schema");
const router = (0, express_1.Router)();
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
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), market_trade_controller_1.listMarketTradesHandler);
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
router.get('/me', (0, validator_1.validator)(schema_1.listItemRequestSchema), market_trade_controller_1.listUserTradesHandler);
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
router.get('/ohlc/:id', (0, validator_1.validator)(schema_1.idParamSchema), market_trade_controller_1.getOHLCDataHandler);
exports.default = router;
//# sourceMappingURL=market.trade.route.js.map