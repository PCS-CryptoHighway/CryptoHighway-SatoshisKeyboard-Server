"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../../core/middlewares/validator");
const store_item_schema_1 = require("./store.item.schema");
const store_item_controller_1 = require("./store.item.controller");
require("./store.item.rule");
const schema_1 = require("../../../core/types/schema");
const router = (0, express_1.Router)();
/**
 * @openapi
 * /store/items:
 *   post:
 *     summary: Mağazaya item listele
 *     tags: [Store]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userItemId, price]
 *             properties:
 *               userItemId:
 *                 type: string
 *               price:
 *                 type: number
 *               quantity:
 *                 type: integer
 *     responses:
 *       201:
 *         description: Item listelendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Mağaza itemlerini listele
 *     tags: [Store]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *       - $ref: '#/components/parameters/CursorParam'
 *       - $ref: '#/components/parameters/LimitParam'
 *       - $ref: '#/components/parameters/SearchParam'
 *       - $ref: '#/components/parameters/SortParam'
 *       - $ref: '#/components/parameters/QueryParam'
 *     responses:
 *       200:
 *         description: Mağaza item listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.post('/items', (0, validator_1.validator)(store_item_schema_1.createStoreItemRequestSchema), store_item_controller_1.createStoreItemHandler);
/**
 * @openapi
 * /store/items/{id}:
 *   get:
 *     summary: Mağaza itemini getir
 *     tags: [Store]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Mağaza item detayı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   delete:
 *     summary: Mağaza itemini kaldır
 *     tags: [Store]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Item kaldırıldı
 */
router.get('/items/:id', (0, validator_1.validator)(store_item_schema_1.getStoreItemRequestSchema), store_item_controller_1.getStoreItemHandler);
router.delete('/items/:id', (0, validator_1.validator)(store_item_schema_1.deleteStoreItemRequestSchema), store_item_controller_1.deleteStoreItemHandler);
router.get('/items', (0, validator_1.validator)(schema_1.listItemRequestSchema), store_item_controller_1.listStoreItemsHandler);
/**
 * @openapi
 * /store/items/{id}/purchase:
 *   post:
 *     summary: Mağaza itemini satın al
 *     tags: [Store]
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
 *               quantity:
 *                 type: integer
 *                 default: 1
 *     responses:
 *       200:
 *         description: Satın alma başarılı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/items/:id/purchase', (0, validator_1.validator)(store_item_schema_1.purchaseStoreItemRequestSchema), store_item_controller_1.purchaseStoreItemHandler);
/**
 * @openapi
 * /store/items/market-buy:
 *   post:
 *     summary: Cascading market-buy — en ucuz active order'lardan başlayarak istenen miktarı doldur
 *     description: |
 *       Kullanıcı specific bir order ID seçmez. itemCode + level + quantity verir,
 *       backend price ASC + createdAt ASC FIFO sırasıyla active StoreItem'ları doldurur.
 *       Yeterli active order/gold yoksa partial=true ile döner.
 *       Buyer'ın kendi sattığı order'lar otomatik filtrelenir.
 *     tags: [Store]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [itemCode, quantity]
 *             properties:
 *               itemCode:
 *                 type: string
 *                 example: REFINEMENT_BOOST_SCROLL
 *               level:
 *                 type: integer
 *                 default: 0
 *                 description: Equipment seviyesi; consumable için 0
 *               quantity:
 *                 type: integer
 *                 example: 15
 *     responses:
 *       200:
 *         description: Market-buy result (filledQuantity, totalGoldSpent, orderCount, avgPrice, partial)
 */
router.post('/items/market-buy', (0, validator_1.validator)(store_item_schema_1.marketBuyRequestSchema), store_item_controller_1.marketBuyHandler);
/**
 * @openapi
 * /store/items/{id}/bid:
 *   post:
 *     summary: Mağaza itemine teklif ver
 *     tags: [Store]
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
 *     responses:
 *       200:
 *         description: Teklif verildi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/items/:id/bid', (0, validator_1.validator)(store_item_schema_1.bidStoreItemRequestSchema), store_item_controller_1.bidStoreItemHandler);
exports.default = router;
//# sourceMappingURL=store.item.route.js.map