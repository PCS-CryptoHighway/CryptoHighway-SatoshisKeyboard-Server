"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../core/middlewares/validator");
const item_schema_1 = require("./item.schema");
const item_controller_1 = require("./item.controller");
const schema_1 = require("../../core/types/schema");
const router = (0, express_1.Router)();
/**
 * Item Routes
 * POST   /      -> Item oluştur
 * PUT    /:id   -> Item güncelle
 * DELETE /:id   -> Item sil
 * GET    /:id   -> Item getir (includes destekler)
 * GET    /      -> Item listele
 */
/**
 * @openapi
 * /items:
 *   post:
 *     summary: Item oluştur
 *     tags: [Item]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, slug, categoryId]
 *             properties:
 *               name:
 *                 type: string
 *               slug:
 *                 type: string
 *               categoryId:
 *                 type: string
 *               description:
 *                 type: string
 *               rarity:
 *                 type: string
 *               thumbnail:
 *                 type: string
 *     responses:
 *       201:
 *         description: Item oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Itemları listele
 *     tags: [Item]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *       - $ref: '#/components/parameters/SearchParam'
 *       - $ref: '#/components/parameters/SortParam'
 *       - $ref: '#/components/parameters/IncludesParam'
 *     responses:
 *       200:
 *         description: Item listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.post('/', (0, validator_1.validator)(item_schema_1.createItemRequestSchema), item_controller_1.createItemHandler);
/**
 * @openapi
 * /items/{id}:
 *   put:
 *     summary: Item güncelle
 *     tags: [Item]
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
 *               name:
 *                 type: string
 *               description:
 *                 type: string
 *               rarity:
 *                 type: string
 *               thumbnail:
 *                 type: string
 *     responses:
 *       200:
 *         description: Güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   delete:
 *     summary: Item sil
 *     tags: [Item]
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
 *     summary: Item getir
 *     tags: [Item]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - $ref: '#/components/parameters/IncludesParam'
 *     responses:
 *       200:
 *         description: Item detayı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.put('/:id', (0, validator_1.validator)(item_schema_1.updateItemRequestSchema), item_controller_1.updateItemHandler);
router.delete('/:id', (0, validator_1.validator)(item_schema_1.deleteItemRequestSchema), item_controller_1.deleteItemHandler);
router.get('/:id', (0, validator_1.validator)(item_schema_1.getItemRequestSchema), item_controller_1.getItemHandler);
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), item_controller_1.listItemHandler);
exports.default = router;
//# sourceMappingURL=item.route.js.map