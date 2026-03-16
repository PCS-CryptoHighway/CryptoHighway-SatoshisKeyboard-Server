"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../core/middlewares/validator");
const category_controller_1 = require("./category.controller");
const category_schema_1 = require("./category.schema");
const schema_1 = require("../../core/types/schema");
const router = (0, express_1.Router)();
/**
 * Category Routes
 * POST   /            -> Kategori oluştur
 * PUT    /:id         -> Kategori güncelle
 * DELETE /:id         -> Kategori sil
 * GET    /:id         -> Kategori getir (includes destekler)
 * GET    /            -> Kategori listele
 * GET    /:id/items   -> Kategoriye bağlı item'lar
 */
/**
 * @openapi
 * /categories:
 *   post:
 *     summary: Kategori oluştur
 *     tags: [Category]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, slug]
 *             properties:
 *               name:
 *                 type: string
 *               slug:
 *                 type: string
 *               description:
 *                 type: string
 *               gameId:
 *                 type: string
 *     responses:
 *       201:
 *         description: Kategori oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Kategorileri listele
 *     tags: [Category]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *       - $ref: '#/components/parameters/SearchParam'
 *       - $ref: '#/components/parameters/SortParam'
 *       - $ref: '#/components/parameters/IncludesParam'
 *     responses:
 *       200:
 *         description: Kategori listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.post('/', (0, validator_1.validator)(category_schema_1.createCategoryRequestSchema), category_controller_1.createCategoryHandler);
/**
 * @openapi
 * /categories/{id}:
 *   put:
 *     summary: Kategori güncelle
 *     tags: [Category]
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
 *     responses:
 *       200:
 *         description: Güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   delete:
 *     summary: Kategori sil
 *     tags: [Category]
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
 *     summary: Kategori getir
 *     tags: [Category]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - $ref: '#/components/parameters/IncludesParam'
 *     responses:
 *       200:
 *         description: Kategori detayı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.put('/:id', (0, validator_1.validator)(category_schema_1.updateCategoryRequestSchema), category_controller_1.updateCategoryHandler);
router.delete('/:id', (0, validator_1.validator)(category_schema_1.deleteCategoryRequestSchema), category_controller_1.deleteCategoryHandler);
router.get('/:id', (0, validator_1.validator)(category_schema_1.getCategoryRequestSchema), category_controller_1.getCategoryHandler);
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), category_controller_1.listCategoryHandler);
/**
 * @openapi
 * /categories/{id}/items:
 *   get:
 *     summary: Kategoriye bağlı itemlar
 *     tags: [Category]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Item listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/:id/items', (0, validator_1.validator)(category_schema_1.getCategoryRequestSchema), category_controller_1.getCategoryItemsHandler);
exports.default = router;
//# sourceMappingURL=category.route.js.map