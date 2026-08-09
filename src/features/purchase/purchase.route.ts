import { Router } from 'express';
import { createPurchaseRequestSchema } from './purchase.schema';
import { validator } from '../../core/middlewares/validator';
import {
  getAllPurchasesHandler,
  purchaseHandler,
  getPackCatalogHandler,
} from './purchase.controller';
import { listItemRequestSchema } from '../../core/types/schema';
const router = Router();

/**
 * @openapi
 * /purchases:
 *   post:
 *     summary: Satın alma oluştur
 *     tags: [Purchase]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [productId, platform, receipt]
 *             properties:
 *               productId:
 *                 type: string
 *               platform:
 *                 type: string
 *                 enum: [ios, android]
 *               receipt:
 *                 type: string
 *     responses:
 *       201:
 *         description: Satın alma başarılı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Satın almaları listele
 *     tags: [Purchase]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *     responses:
 *       200:
 *         description: Satın alma listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
// SUBMISSION BLOCKER kapanışı (2026-08-10): starter_099 + season premium
// için iOS'ta satın alma yüzeyi yoktu — katalog ucu PacksContent'i besler.
// Kalkan-farkındalı: D1 bloklu pack'ler listeye HİÇ girmez (ölü buton doğmaz).
router.get('/packs/catalog', getPackCatalogHandler);
router.post('/', validator(createPurchaseRequestSchema), purchaseHandler);
router.get('/', validator(listItemRequestSchema), getAllPurchasesHandler);

export default router;
