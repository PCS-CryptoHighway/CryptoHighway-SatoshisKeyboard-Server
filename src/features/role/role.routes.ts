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
} from './role.schema';
import {
  addRolePermissionsHandler,
  createRoleHandler,
  deleteRoleHandler,
  deleteRolePermissionsHandler,
  getRoleHandler,
  listRoleHandler,
  updateRoleHandler,
} from './role.controller';
import { requirePermission } from '../../core/middlewares/permission';

const router = Router();

/**
 * Role Routes
 * POST            /                 -> Rol oluştur
 * PUT             /:id              -> Rol güncelle
 * DELETE          /:id              -> Rol sil
 * GET             /:id              -> Rol getir (includes destekler)
 * GET             /                 -> Rol listele
 * POST, DELETE    /:id/permissions  -> Role permission ekle/sil
 */
/**
 * @openapi
 * /roles:
 *   post:
 *     summary: Yeni bir rol oluşturur
 *     tags: [Role]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateRoleBody'
 *     responses:
 *       201:
 *         description: Rol başarıyla oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Role'
 *       400:
 *         description: Geçersiz istek / validation hatası
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Kimlik doğrulama başarısız
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       403:
 *         description: Yetki reddedildi (sadece ADMIN)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       409:
 *         description: Role zaten mevcut
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Sunucu hatası
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'

 *   get:
 *     summary: Tüm rolleri listeler (paginated)
 *     tags: [Role]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *           minimum: 1
 *         description: Sayfa numarası
 *       - in: query
 *         name: size
 *         schema:
 *           type: integer
 *           default: 10
 *           minimum: 1
 *           maximum: 100
 *         description: Sayfa başına öğe sayısı
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Aranacak kelime (name alanında)
 *       - in: query
 *         name: sort
 *         schema:
 *           type: string
 *           example: "(name) asc"
 *         description: Sıralama
 *       - in: query
 *         name: query
 *         schema:
 *           type: string
 *           example: "status==ACTIVE"
 *         description: Filtre (field==value)
 *     responses:
 *       200:
 *         description: Paginated rol listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/RolePageResult'
 *       401:
 *         description: Kimlik doğrulama başarısız
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       403:
 *         description: Yetki reddedildi (sadece ADMIN)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Sunucu hatası
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'

 * /roles/{id}:
 *   get:
 *     summary: Rol detayını getirir
 *     tags: [Role]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Role ID
 *     responses:
 *       200:
 *         description: Rol detayları
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Role'
 *       401:
 *         description: Kimlik doğrulama başarısız
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       403:
 *         description: Yetki reddedildi (sadece ADMIN)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Rol bulunamadı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Sunucu hatası
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'

 *   put:
 *     summary: Rolü günceller
 *     tags: [Role]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Role ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdateRoleBody'
 *     responses:
 *       200:
 *         description: Rol başarıyla güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Role'
 *       400:
 *         description: Geçersiz istek / validation hatası
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Kimlik doğrulama başarısız
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       403:
 *         description: Yetki reddedildi (sadece ADMIN)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Rol bulunamadı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Sunucu hatası
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'

 *   delete:
 *     summary: Rolü siler
 *     tags: [Role]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Role ID
 *     responses:
 *       204:
 *         description: Rol başarıyla silindi (No Content)
 *       401:
 *         description: Kimlik doğrulama başarısız
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       403:
 *         description: Yetki reddedildi (sadece ADMIN)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Rol bulunamadı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Sunucu hatası
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'

 * /roles/{id}/permissions:
 *   post:
 *     summary: Role bir veya birden fazla permission ekler
 *     tags: [Role]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Role ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/AddRolePermissionsBody'
 *     responses:
 *       200:
 *         description: Permission(lar) başarıyla eklendi
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 count:
 *                   type: integer
 *                   example: 2
 *       400:
 *         description: Geçersiz istek / validation hatası
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Kimlik doğrulama başarısız
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       403:
 *         description: Yetki reddedildi (sadece ADMIN)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Role bulunamadı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Sunucu hatası
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'

 *   delete:
 *     summary: Role ait permission(ları) siler
 *     tags: [Role]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Role ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/DeleteRolePermissionsBody'
 *     responses:
 *       204:
 *         description: Permission(lar) başarıyla silindi (No Content)
 *       400:
 *         description: Geçersiz istek / validation hatası
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Kimlik doğrulama başarısız
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       403:
 *         description: Yetki reddedildi (sadece ADMIN)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Role bulunamadı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Sunucu hatası
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'

 *
 * components:
 *   schemas:
 *     CreateRoleBody:
 *       type: object
 *       required: [name, status]
 *       properties:
 *         name:
 *           type: string
 *           example: "moderator"
 *         status:
 *           type: string
 *           enum: [ACTIVE, INACTIVE]
 *           example: "ACTIVE"
 *     UpdateRoleBody:
 *       type: object
 *       properties:
 *         name:
 *           type: string
 *           example: "admin"
 *         status:
 *           type: string
 *           enum: [ACTIVE, INACTIVE]
 *           example: "INACTIVE"
 *     AddRolePermissionsBody:
 *       type: object
 *       required: [permissionIds]
 *       properties:
 *         permissionIds:
 *           type: array
 *           items:
 *             type: string
 *           example: ["perm_123", "perm_456"]
 *     DeleteRolePermissionsBody:
 *       type: object
 *       properties:
 *         permissionIds:
 *           type: array
 *           items:
 *             type: string
 *           example: ["perm_123", "perm_456"]
 *         all:
 *           type: boolean
 *           description: "Tüm permission'ları silmek için true gönderilebilir."
 *           example: false
 *     Role:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *           example: "role_1a2b3c"
 *         name:
 *           type: string
 *           example: "admin"
 *         status:
 *           type: string
 *           enum: [ACTIVE, INACTIVE]
 *           example: "ACTIVE"
 *         createdAt:
 *           type: string
 *           format: date-time
 *           example: "2024-07-22T18:34:00.000Z"
 *         updatedAt:
 *           type: string
 *           format: date-time
 *           example: "2024-07-22T18:34:00.000Z"
 *     RolePageResult:
 *       type: object
 *       properties:
 *         data:
 *           type: array
 *           items:
 *             $ref: '#/components/schemas/Role'
 *         page:
 *           type: integer
 *           example: 1
 *         size:
 *           type: integer
 *           example: 10
 *         totalItems:
 *           type: integer
 *           example: 50
 *         totalPages:
 *           type: integer
 *           example: 5
 *         hasNextPage:
 *           type: boolean
 *           example: true
 *         hasPrevPage:
 *           type: boolean
 *           example: false
 *     Error:
 *       type: object
 *       properties:
 *         status:
 *           type: string
 *           example: error
 *         message:
 *           type: string
 *           example: "name: Required"
 *         details:
 *           type: object
 *           nullable: true
 */

router.post(
  '/',
  requirePermission('role/CREATE', ['ADMIN']),
  validator(createRoleRequestSchema),
  createRoleHandler,
);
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
router.post(
  '/:id/permissions',
  requirePermission('role/ADD_PERMISSION', ['ADMIN']),
  validator(addRolePermissionsRequestSchema),
  addRolePermissionsHandler,
);
router.delete(
  '/:id/permissions',
  requirePermission('role/DELETE_PERMISSION', ['ADMIN']),
  validator(deleteRolePermissionsRequestSchema),
  deleteRolePermissionsHandler,
);

export default router;
