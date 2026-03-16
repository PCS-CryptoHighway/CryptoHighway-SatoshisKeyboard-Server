"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const store_product_controller_1 = require("./store-product.controller");
const validator_1 = require("../../core/middlewares/validator");
const store_product_schema_1 = require("./store-product.schema");
const router = (0, express_1.Router)();
/**
 * @openapi
 * /store-products:
 *   post:
 *     summary: Mağaza ürünü oluştur
 *     tags: [StoreProduct]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, price]
 *             properties:
 *               name:
 *                 type: string
 *               price:
 *                 type: number
 *               description:
 *                 type: string
 *               items:
 *                 type: array
 *                 items:
 *                   type: object
 *     responses:
 *       201:
 *         description: Ürün oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Mağaza ürünlerini listele
 *     tags: [StoreProduct]
 *     responses:
 *       200:
 *         description: Ürün listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/', (0, validator_1.validator)(store_product_schema_1.createStoreProductRequestSchema), store_product_controller_1.createStoreProductHandler);
router.get('/', store_product_controller_1.getStoreProductsHandler);
/**
 * @openapi
 * /store-products/{id}:
 *   get:
 *     summary: Mağaza ürünü getir
 *     tags: [StoreProduct]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Ürün detayı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   put:
 *     summary: Mağaza ürünü güncelle
 *     tags: [StoreProduct]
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
 *               price:
 *                 type: number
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
 *     summary: Mağaza ürünü sil
 *     tags: [StoreProduct]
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
router.get('/:id', store_product_controller_1.getStoreProductHandler);
router.put('/:id', (0, validator_1.validator)(store_product_schema_1.updateStoreProductRequestSchema), store_product_controller_1.updateStoreProductHandler);
router.delete('/:id', store_product_controller_1.deleteStoreProductHandler);
exports.default = router;
//# sourceMappingURL=store-product.route.js.map