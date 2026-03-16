import { Router } from 'express';
import {
  createStoreProductHandler,
  getStoreProductsHandler,
  deleteStoreProductHandler,
  getStoreProductHandler,
  updateStoreProductHandler,
} from './store-product.controller';
import { validator } from '../../core/middlewares/validator';
import {
  createStoreProductRequestSchema,
  updateStoreProductRequestSchema,
} from './store-product.schema';

const router = Router();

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
router.post('/', validator(createStoreProductRequestSchema), createStoreProductHandler);
router.get('/', getStoreProductsHandler);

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
router.get('/:id', getStoreProductHandler);
router.put('/:id', validator(updateStoreProductRequestSchema), updateStoreProductHandler);
router.delete('/:id', deleteStoreProductHandler);

export default router;
