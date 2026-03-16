"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const user_store_controller_1 = require("./user.store.controller");
const router = (0, express_1.Router)({ mergeParams: true });
/**
 * @openapi
 * /users/{id}/store/sales:
 *   get:
 *     summary: Kullanıcının mağaza satışları
 *     tags: [UserStore]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Satış listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.get('/sales', user_store_controller_1.listUserStoreSalesHandler);
/**
 * @openapi
 * /users/{id}/store/purchases:
 *   get:
 *     summary: Kullanıcının mağaza satın alımları
 *     tags: [UserStore]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Satın alım listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.get('/purchases', user_store_controller_1.listUserStorePurchasesHandler);
/**
 * @openapi
 * /users/{id}/store/items:
 *   get:
 *     summary: Kullanıcının mağaza itemleri
 *     tags: [UserStore]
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
 *               $ref: '#/components/schemas/ListResponse'
 */
router.get('/items', user_store_controller_1.listUserStoreItemsHandler);
/**
 * @openapi
 * /users/{id}/store/items/bids:
 *   get:
 *     summary: Kullanıcının mağaza itemlerine gelen teklifler
 *     tags: [UserStore]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Teklif listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.get('/items/bids', user_store_controller_1.listUserStoreItemBidsHandler);
/**
 * @openapi
 * /users/{id}/store/items/bids/{bidId}/accept:
 *   post:
 *     summary: Teklifi kabul et
 *     tags: [UserStore]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: bidId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Teklif kabul edildi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/items/bids/:bidId/accept', user_store_controller_1.acceptStoreItemBidHandler);
/**
 * @openapi
 * /users/{id}/store/items/bids/{bidId}/reject:
 *   post:
 *     summary: Teklifi reddet
 *     tags: [UserStore]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: bidId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Teklif reddedildi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/items/bids/:bidId/reject', user_store_controller_1.rejectStoreItemBidHandler);
/**
 * @openapi
 * /users/{id}/store/items/bids/{bidId}/pending:
 *   post:
 *     summary: Teklifi beklemede işaretle
 *     tags: [UserStore]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: bidId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Teklif beklemede
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/items/bids/:bidId/pending', user_store_controller_1.pendingStoreItemBidHandler);
/**
 * @openapi
 * /users/{id}/store/bids:
 *   get:
 *     summary: Kullanıcının verdiği teklifler
 *     tags: [UserStore]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Teklif listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.get('/bids', user_store_controller_1.listUserStoreBidsHandler);
/**
 * @openapi
 * /users/{id}/store/bids/{bidId}/cancel:
 *   post:
 *     summary: Teklifi iptal et
 *     tags: [UserStore]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: bidId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Teklif iptal edildi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/bids/:bidId/cancel', user_store_controller_1.cancelStoreItemBidHandler);
exports.default = router;
//# sourceMappingURL=user.store.route.js.map