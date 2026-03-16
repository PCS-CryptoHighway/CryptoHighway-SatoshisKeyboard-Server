"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const order_controller_1 = require("./order.controller");
const validator_1 = require("../../../core/middlewares/validator");
const order_schema_1 = require("./order.schema");
const router = (0, express_1.Router)();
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
router.post('/', (0, validator_1.validator)(order_schema_1.createOrderRequestSchema), order_controller_1.createOrderHandler);
router.get('/', order_controller_1.getOrdersHandler);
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
router.post('/:id/close', order_controller_1.closeOrderHandler);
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
router.put('/:id', (0, validator_1.validator)(order_schema_1.editOrderRequestSchema), order_controller_1.editOrderHandler);
exports.default = router;
//# sourceMappingURL=order.route.js.map