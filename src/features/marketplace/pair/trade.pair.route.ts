import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import {
  listTradePairsHandler,
  getTradePairHandler,
  createTradePairHandler,
  listPairsForItemHandler,
  listTradeableItemsHandler,
} from './trade.pair.controller';
import { idParamSchema } from '../../../core/types/schema';
import { z } from 'zod';
import { requirePermission } from '../../../core/middlewares/permission';

const createTradePairSchema = z.object({
  body: z.object({
    baseItemId: z.string().uuid('baseItemId must be a valid UUID'),
    quoteAsset: z.enum(['USD', 'ITEM']),
    quoteItemId: z.string().uuid('quoteItemId must be a valid UUID').optional(),
    minQuantity: z.number().int().min(1).optional(),
    pricePrecision: z.number().int().min(0).max(8).optional(),
  }),
});

const router = Router();

// List all active trade pairs
/**
 * @openapi
 * /marketplace/pairs:
 *   get:
 *     summary: Tüm işlem çiftlerini listele
 *     tags: [TradePair]
 *     responses:
 *       200:
 *         description: İşlem çifti listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   post:
 *     summary: İşlem çifti oluştur (Admin)
 *     tags: [TradePair]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [baseItemId, quoteAsset]
 *             properties:
 *               baseItemId:
 *                 type: string
 *                 format: uuid
 *               quoteAsset:
 *                 type: string
 *                 enum: [USD, ITEM]
 *               quoteItemId:
 *                 type: string
 *                 format: uuid
 *               minQuantity:
 *                 type: integer
 *                 minimum: 1
 *               pricePrecision:
 *                 type: integer
 *                 minimum: 0
 *                 maximum: 8
 *     responses:
 *       201:
 *         description: İşlem çifti oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/', listTradePairsHandler);

// Get single trade pair
/**
 * @openapi
 * /marketplace/pairs/{id}:
 *   get:
 *     summary: İşlem çifti getir
 *     tags: [TradePair]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: İşlem çifti detayı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/:id', validator(idParamSchema), getTradePairHandler);

// Create trade pair (Admin only)
router.post(
  '/',
  requirePermission('ADMIN'),
  validator(createTradePairSchema),
  createTradePairHandler,
);

// List tradeable items (unique base items)
/**
 * @openapi
 * /marketplace/pairs/items/tradeable:
 *   get:
 *     summary: İşlem yapılabilir itemlar
 *     tags: [TradePair]
 *     responses:
 *       200:
 *         description: İşlem yapılabilir item listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/items/tradeable', listTradeableItemsHandler);

// List pairs for specific base item
/**
 * @openapi
 * /marketplace/pairs/for-item/{itemId}:
 *   get:
 *     summary: Item için işlem çiftleri
 *     tags: [TradePair]
 *     parameters:
 *       - in: path
 *         name: itemId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: İşlem çifti listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get(
  '/for-item/:itemId',
  validator(z.object({ params: z.object({ itemId: z.string().uuid() }) })),
  listPairsForItemHandler,
);

export default router;
