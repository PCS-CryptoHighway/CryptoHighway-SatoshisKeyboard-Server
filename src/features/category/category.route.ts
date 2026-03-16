import { Router } from 'express';
import { requirePermission } from '../../core/middlewares/permission';
import { validator } from '../../core/middlewares/validator';
import {
  createCategoryHandler,
  deleteCategoryHandler,
  getCategoryHandler,
  getCategoryItemsHandler,
  listCategoryHandler,
  updateCategoryHandler,
} from './category.controller';
import {
  createCategoryRequestSchema,
  deleteCategoryRequestSchema,
  getCategoryRequestSchema,
  updateCategoryRequestSchema,
} from './category.schema';
import { listItemRequestSchema } from '../../core/types/schema';

const router = Router();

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
router.post('/', validator(createCategoryRequestSchema), createCategoryHandler);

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
router.put('/:id', validator(updateCategoryRequestSchema), updateCategoryHandler);

router.delete('/:id', validator(deleteCategoryRequestSchema), deleteCategoryHandler);

router.get('/:id', validator(getCategoryRequestSchema), getCategoryHandler);

router.get('/', validator(listItemRequestSchema), listCategoryHandler);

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
router.get('/:id/items', validator(getCategoryRequestSchema), getCategoryItemsHandler);

export default router;
