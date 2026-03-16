import { Router } from 'express';
import {
  listUserStoreSalesHandler,
  listUserStorePurchasesHandler,
  listUserStoreItemsHandler,
  listUserStoreItemBidsHandler,
  listUserStoreBidsHandler,
  acceptStoreItemBidHandler,
  rejectStoreItemBidHandler,
  pendingStoreItemBidHandler,
  cancelStoreItemBidHandler,
} from './user.store.controller';

const router = Router({ mergeParams: true });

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
router.get('/sales', listUserStoreSalesHandler);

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
router.get('/purchases', listUserStorePurchasesHandler);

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
router.get('/items', listUserStoreItemsHandler);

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
router.get('/items/bids', listUserStoreItemBidsHandler);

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
router.post('/items/bids/:bidId/accept', acceptStoreItemBidHandler);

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
router.post('/items/bids/:bidId/reject', rejectStoreItemBidHandler);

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
router.post('/items/bids/:bidId/pending', pendingStoreItemBidHandler);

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
router.get('/bids', listUserStoreBidsHandler);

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
router.post('/bids/:bidId/cancel', cancelStoreItemBidHandler);

export default router;
