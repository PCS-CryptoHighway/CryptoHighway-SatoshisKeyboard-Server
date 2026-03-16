import { Router } from 'express';
import { validator } from '../../core/middlewares/validator';
import { requirePermission } from '../../core/middlewares/permission';
import {
  createPermissionRequestSchema,
  updatePermissionRequestSchema,
  permissionIdParamSchema,
} from './permission.schema';
import {
  createPermissionHandler,
  updatePermissionHandler,
  deletePermissionHandler,
  getPermissionHandler,
  listPermissionHandler,
} from './permission.controller';
import { listItemRequestSchema } from '../../core/types/schema';

const router = Router();

/**
 * @openapi
 * /permissions:
 *   post:
 *     summary: İzin oluştur
 *     tags: [Permission]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name]
 *             properties:
 *               name:
 *                 type: string
 *               description:
 *                 type: string
 *     responses:
 *       201:
 *         description: İzin oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: İzinleri listele
 *     tags: [Permission]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *       - $ref: '#/components/parameters/SearchParam'
 *       - $ref: '#/components/parameters/SortParam'
 *     responses:
 *       200:
 *         description: İzin listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.post('/', validator(createPermissionRequestSchema), createPermissionHandler);

/**
 * @openapi
 * /permissions/{id}:
 *   put:
 *     summary: İzin güncelle
 *     tags: [Permission]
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
 *     summary: İzin sil
 *     tags: [Permission]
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
 *     summary: İzin getir
 *     tags: [Permission]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: İzin detayı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.put('/:id', validator(updatePermissionRequestSchema), updatePermissionHandler);

router.delete('/:id', validator(permissionIdParamSchema), deletePermissionHandler);

router.get('/:id', validator(permissionIdParamSchema), getPermissionHandler);

router.get('/', validator(listItemRequestSchema), listPermissionHandler);

export default router;
