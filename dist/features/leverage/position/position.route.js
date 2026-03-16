"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../../core/middlewares/validator");
const position_schema_1 = require("./position.schema");
const position_controller_1 = require("./position.controller");
const schema_1 = require("../../../core/types/schema");
const router = (0, express_1.Router)();
//TODO: TESTLER YAZILACAK
/**
 * @openapi
 * /positions/{id}:
 *   put:
 *     summary: Pozisyona emir ekle
 *     tags: [Leverage]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [amount]
 *             properties:
 *               amount:
 *                 type: number
 *               leverage:
 *                 type: integer
 *     responses:
 *       200:
 *         description: Emir eklendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.put('/:id', (0, validator_1.validator)(position_schema_1.addOrderRequestSchema), position_controller_1.addOrderHandler);
/**
 * @openapi
 * /positions/{id}/close:
 *   post:
 *     summary: Pozisyonu kapat
 *     tags: [Leverage]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Pozisyon kapatıldı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/:id/close', position_controller_1.closePositionHandler);
/**
 * @openapi
 * /positions:
 *   get:
 *     summary: Pozisyonları listele
 *     tags: [Leverage]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *       - $ref: '#/components/parameters/CursorParam'
 *       - $ref: '#/components/parameters/LimitParam'
 *     responses:
 *       200:
 *         description: Pozisyon listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), position_controller_1.getPositionsHandler);
/**
 * @openapi
 * /positions/close-all:
 *   delete:
 *     summary: Tüm pozisyonları kapat
 *     tags: [Leverage]
 *     responses:
 *       200:
 *         description: Tüm pozisyonlar kapatıldı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.delete('/close-all', position_controller_1.closeAllPositionsHandler);
/**
 * @openapi
 * /positions/harvest-profits:
 *   post:
 *     summary: Karları topla
 *     tags: [Leverage]
 *     responses:
 *       200:
 *         description: Karlar toplandı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/harvest-profits', position_controller_1.harvestProfitsHandler);
/**
 * @openapi
 * /positions/harvest-profits/preview:
 *   get:
 *     summary: Kar toplama önizlemesi
 *     tags: [Leverage]
 *     responses:
 *       200:
 *         description: Önizleme bilgisi
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   properties:
 *                     totalProfit:
 *                       type: number
 *                     positions:
 *                       type: array
 *                       items:
 *                         type: object
 */
router.get('/harvest-profits/preview', position_controller_1.harvestPreviewHandler);
exports.default = router;
//# sourceMappingURL=position.route.js.map