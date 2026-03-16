"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../../core/middlewares/validator");
const caravan_topup_schema_1 = require("./caravan.topup.schema");
const caravan_topup_controller_1 = require("./caravan.topup.controller");
const schema_1 = require("../../../core/types/schema");
const router = (0, express_1.Router)();
/**
 * Caravan TopUp Routes
 * POST   /      -> TopUp oluştur
 * PUT    /:id   -> TopUp güncelle
 * DELETE /:id   -> TopUp sil
 * GET    /:id   -> TopUp getir
 * GET    /      -> TopUp listele
 */
/**
 * @openapi
 * /caravan/topups:
 *   post:
 *     summary: Caravan top-up oluştur
 *     tags: [Caravan]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [caravanItemId, amount, price]
 *             properties:
 *               caravanItemId:
 *                 type: string
 *               amount:
 *                 type: integer
 *               price:
 *                 type: number
 *     responses:
 *       201:
 *         description: Top-up oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Top-up listesi
 *     tags: [Caravan]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *     responses:
 *       200:
 *         description: Top-up listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.post('/', (0, validator_1.validator)(caravan_topup_schema_1.createTopUpRequestSchema), caravan_topup_controller_1.createTopUpHandler);
/**
 * @openapi
 * /caravan/topups/{id}:
 *   put:
 *     summary: Top-up güncelle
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
 *               amount:
 *                 type: integer
 *               price:
 *                 type: number
 *     responses:
 *       200:
 *         description: Güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   delete:
 *     summary: Top-up sil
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
 *   get:
 *     summary: Top-up getir
 *     tags: [Caravan]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Top-up detayı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.put('/:id', (0, validator_1.validator)(caravan_topup_schema_1.updateTopUpRequestSchema), caravan_topup_controller_1.updateTopUpHandler);
router.delete('/:id', (0, validator_1.validator)(caravan_topup_schema_1.deleteTopUpRequestSchema), caravan_topup_controller_1.deleteTopUpHandler);
router.get('/:id', (0, validator_1.validator)(caravan_topup_schema_1.getTopUpRequestSchema), caravan_topup_controller_1.getTopUpHandler);
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), caravan_topup_controller_1.listTopUpHandler);
exports.default = router;
//# sourceMappingURL=caravan.topup.route.js.map