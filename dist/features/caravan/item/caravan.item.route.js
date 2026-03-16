"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../../core/middlewares/validator");
const caravan_item_schema_1 = require("./caravan.item.schema");
const caravan_item_controller_1 = require("./caravan.item.controller");
require("./caravan.item.rules");
const schema_1 = require("../../../core/types/schema");
const router = (0, express_1.Router)();
/**
 * @openapi
 * /caravan/items:
 *   post:
 *     summary: Caravan item oluştur
 *     tags: [Caravan]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [itemId, price, stock]
 *             properties:
 *               itemId:
 *                 type: string
 *               price:
 *                 type: number
 *               stock:
 *                 type: integer
 *               startDate:
 *                 type: string
 *                 format: date-time
 *               endDate:
 *                 type: string
 *                 format: date-time
 *     responses:
 *       201:
 *         description: Caravan item oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Tüm caravan itemları listele
 *     tags: [Caravan]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *     responses:
 *       200:
 *         description: Caravan item listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.post('/', (0, validator_1.validator)(caravan_item_schema_1.createCaravanItemRequestSchema), caravan_item_controller_1.createCaravanItemHandler);
/**
 * @openapi
 * /caravan/items/current:
 *   get:
 *     summary: Aktif caravan itemları
 *     tags: [Caravan]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *     responses:
 *       200:
 *         description: Aktif caravan item listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.get('/current', (0, validator_1.validator)(schema_1.listItemRequestSchema), caravan_item_controller_1.getActiveCaravanItemsHandler);
/**
 * @openapi
 * /caravan/items/{id}:
 *   put:
 *     summary: Caravan item güncelle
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
 *               price:
 *                 type: number
 *               stock:
 *                 type: integer
 *               endDate:
 *                 type: string
 *                 format: date-time
 *     responses:
 *       200:
 *         description: Güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Caravan item getir
 *     tags: [Caravan]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Caravan item detayı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   delete:
 *     summary: Caravan item sil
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
 */
router.put('/:id', (0, validator_1.validator)(caravan_item_schema_1.updateCaravanItemRequestSchema), caravan_item_controller_1.updateCaravanItemHandler);
router.get('/:id', caravan_item_controller_1.getCaravanItemByIdHandler);
router.delete('/:id', caravan_item_controller_1.deleteCaravanItemHandler);
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), caravan_item_controller_1.getAllCaravanItemsHandler);
exports.default = router;
//# sourceMappingURL=caravan.item.route.js.map