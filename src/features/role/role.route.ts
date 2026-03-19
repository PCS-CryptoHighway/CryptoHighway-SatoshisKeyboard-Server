import { Router } from 'express';
import { validator } from '../../core/middlewares/validator';
import { listItemRequestSchema } from '../../core/types/schema';
import {
  createRoleRequestSchema,
  deleteRoleRequestSchema,
  updateRoleRequestSchema,
  addRolePermissionsRequestSchema,
  deleteRolePermissionsRequestSchema,
  getRoleRequestSchema,
  assignRoleRequestSchema,
  removeRoleRequestSchema,
} from './role.schema';
import {
  addRolePermissionsHandler,
  assignRoleHandler,
  createRoleHandler,
  deleteRoleHandler,
  deleteRolePermissionsHandler,
  getRoleHandler,
  listRoleHandler,
  removeRoleHandler,
  updateRoleHandler,
} from './role.controller';
import { requirePermission } from '../../core/middlewares/permission';

const router = Router();

/**
 * @openapi
 * /roles:
 *   post:
 *     summary: Rol oluştur (Admin)
 *     tags: [Role]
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
 *         description: Rol oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Rolleri listele (Admin)
 *     tags: [Role]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *       - $ref: '#/components/parameters/SearchParam'
 *       - $ref: '#/components/parameters/SortParam'
 *     responses:
 *       200:
 *         description: Rol listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.post(
  '/',
  requirePermission('role/CREATE', ['ADMIN']),
  validator(createRoleRequestSchema),
  createRoleHandler,
);

/**
 * @openapi
 * /roles/{id}:
 *   put:
 *     summary: Rol güncelle (Admin)
 *     tags: [Role]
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
 *     summary: Rol sil (Admin)
 *     tags: [Role]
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
 *     summary: Rol getir (Admin)
 *     tags: [Role]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Rol detayı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.put(
  '/:id',
  requirePermission('role/UPDATE', ['ADMIN']),
  validator(updateRoleRequestSchema),
  updateRoleHandler,
);
router.delete(
  '/:id',
  requirePermission('role/DELETE', ['ADMIN']),
  validator(deleteRoleRequestSchema),
  deleteRoleHandler,
);
router.get(
  '/:id',
  requirePermission('role/READ', ['ADMIN']),
  validator(getRoleRequestSchema),
  getRoleHandler,
);
router.get(
  '/',
  requirePermission('role/READ', ['ADMIN']),
  validator(listItemRequestSchema),
  listRoleHandler,
);

/**
 * @openapi
 * /roles/{id}/permissions:
 *   post:
 *     summary: Role izin ekle (Admin)
 *     tags: [Role]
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
 *             required: [permissionIds]
 *             properties:
 *               permissionIds:
 *                 type: array
 *                 items:
 *                   type: string
 *     responses:
 *       200:
 *         description: İzinler eklendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   delete:
 *     summary: Rolden izin kaldır (Admin)
 *     tags: [Role]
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
 *             required: [permissionIds]
 *             properties:
 *               permissionIds:
 *                 type: array
 *                 items:
 *                   type: string
 *     responses:
 *       200:
 *         description: İzinler kaldırıldı
 */
/**
 * @openapi
 * /roles/assign:
 *   post:
 *     summary: Kullanıcıya rol ata (Super Admin)
 *     tags: [Role]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [roleName, userId]
 *             properties:
 *               roleName:
 *                 type: string
 *                 example: ADMIN
 *               userId:
 *                 type: string
 *     responses:
 *       200:
 *         description: Rol atandı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *       403:
 *         description: Yetkisiz
 *       404:
 *         description: Rol bulunamadı
 */
router.post(
  '/assign',
  requirePermission('role/ASSIGN', ['SUPER_ADMIN']),
  validator(assignRoleRequestSchema),
  assignRoleHandler,
);

/**
 * @openapi
 * /roles/remove:
 *   post:
 *     summary: Kullanıcıdan rol kaldır (Super Admin)
 *     tags: [Role]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [roleName, userId]
 *             properties:
 *               roleName:
 *                 type: string
 *                 example: ADMIN
 *               userId:
 *                 type: string
 *     responses:
 *       204:
 *         description: Rol kaldırıldı
 *       403:
 *         description: Yetkisiz
 *       404:
 *         description: Rol bulunamadı
 */
router.post(
  '/remove',
  requirePermission('role/ASSIGN', ['SUPER_ADMIN']),
  validator(removeRoleRequestSchema),
  removeRoleHandler,
);

router.post(
  '/:id/permissions',
  requirePermission('role/UPDATE', ['ADMIN']),
  validator(addRolePermissionsRequestSchema),
  addRolePermissionsHandler,
);
router.delete(
  '/:id/permissions',
  requirePermission('role/UPDATE', ['ADMIN']),
  validator(deleteRolePermissionsRequestSchema),
  deleteRolePermissionsHandler,
);

export default router;
