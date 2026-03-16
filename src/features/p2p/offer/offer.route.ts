import { Router } from 'express';
import {
  cancelP2POfferHandler,
  createP2POfferHandler,
  listP2POffersHandler,
} from './offer.controller';
import { createP2POfferRequestSchema } from './offer.schema';
import { validator } from '../../../core/middlewares/validator';
import { listItemRequestSchema } from '../../../core/types/schema';
import { requirePermission } from '../../../core/middlewares/permission';

const router = Router();

/**
 * @openapi
 * /offers:
 *   post:
 *     summary: P2P teklif oluştur
 *     tags: [P2P]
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
 *               type:
 *                 type: string
 *                 enum: [BUY, SELL]
 *     responses:
 *       201:
 *         description: Teklif oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: P2P tekliflerini listele
 *     tags: [P2P]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *       - $ref: '#/components/parameters/CursorParam'
 *       - $ref: '#/components/parameters/LimitParam'
 *       - $ref: '#/components/parameters/SearchParam'
 *       - $ref: '#/components/parameters/SortParam'
 *     responses:
 *       200:
 *         description: Teklif listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.post(
  '/',
  requirePermission('offer/CREATE', ['USER']),
  validator(createP2POfferRequestSchema),
  createP2POfferHandler,
);

/**
 * @openapi
 * /offers/{id}:
 *   delete:
 *     summary: P2P teklifini iptal et
 *     tags: [P2P]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Teklif iptal edildi
 */
router.delete('/:id', requirePermission('offer/DELETE', ['USER']), cancelP2POfferHandler);
router.get(
  '/',
  requirePermission('offer/READ', ['USER', 'ADMIN']),
  validator(listItemRequestSchema),
  listP2POffersHandler,
);

export default router;
