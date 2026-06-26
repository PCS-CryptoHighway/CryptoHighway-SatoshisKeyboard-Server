import { Router } from 'express';
import { validator } from '../../core/middlewares/validator';
import {
  createItemRequestSchema,
  updateItemRequestSchema,
  deleteItemRequestSchema,
  getItemRequestSchema,
} from './item.schema';
import {
  createItemHandler,
  deleteItemHandler,
  getItemHandler,
  listItemHandler,
  updateItemHandler,
} from './item.controller';
import { listItemRequestSchema } from '../../core/types/schema';
import { requirePermission } from '../../core/middlewares/permission';

const router = Router();

/**
 * Item Routes
 * POST   /      -> Item oluştur
 * PUT    /:id   -> Item güncelle
 * DELETE /:id   -> Item sil
 * GET    /:id   -> Item getir (includes destekler)
 * GET    /      -> Item listele
 */

/**
 * @openapi
 * /items:
 *   post:
 *     summary: Item oluştur
 *     tags: [Item]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, slug, categoryId]
 *             properties:
 *               name:
 *                 type: string
 *               slug:
 *                 type: string
 *               categoryId:
 *                 type: string
 *               description:
 *                 type: string
 *               rarity:
 *                 type: string
 *               thumbnail:
 *                 type: string
 *     responses:
 *       201:
 *         description: Item oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Itemları listele
 *     tags: [Item]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *       - $ref: '#/components/parameters/SearchParam'
 *       - $ref: '#/components/parameters/SortParam'
 *       - $ref: '#/components/parameters/IncludesParam'
 *     responses:
 *       200:
 *         description: Item listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
// GÜVENLİK (audit HIGH): item KATALOĞU (global Item tanımları) mutasyonları yetki
// gerektirir — yetki middleware'i import edilmiş ama eklenmemişti → herhangi bir
// kullanıcı item oluşturup/güncelleyip/silebiliyordu (game.route ile tutarsız). ADMIN-only.
router.post(
  '/',
  validator(createItemRequestSchema),
  requirePermission('item/CREATE', ['ADMIN']),
  createItemHandler,
);

/**
 * @openapi
 * /items/{id}:
 *   put:
 *     summary: Item güncelle
 *     tags: [Item]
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
 *               rarity:
 *                 type: string
 *               thumbnail:
 *                 type: string
 *     responses:
 *       200:
 *         description: Güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   delete:
 *     summary: Item sil
 *     tags: [Item]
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
 *     summary: Item getir
 *     tags: [Item]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - $ref: '#/components/parameters/IncludesParam'
 *     responses:
 *       200:
 *         description: Item detayı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.put(
  '/:id',
  validator(updateItemRequestSchema),
  requirePermission('item/UPDATE', ['ADMIN']),
  updateItemHandler,
);
router.delete(
  '/:id',
  validator(deleteItemRequestSchema),
  requirePermission('item/DELETE', ['ADMIN']),
  deleteItemHandler,
);
router.get('/:id', validator(getItemRequestSchema), getItemHandler);
router.get('/', validator(listItemRequestSchema), listItemHandler);

export default router;
