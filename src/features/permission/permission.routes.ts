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
 * Permission Routes
 * POST   /      -> Permission oluştur
 * PUT    /:id   -> Permission güncelle
 * DELETE /:id   -> Permission sil
 * GET    /:id   -> Permission getir
 * GET    /      -> Permission listele
 */
/**
 * @openapi
 * /permissions:
 *   post:
 *     summary: Yeni bir yetki (permission) oluşturur
 *     tags: [Permission]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreatePermissionBody'
 *     responses:
 *       201:
 *         description: Permission başarıyla oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Permission'
 *       400:
 *         description: Geçersiz istek / validation hatası
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *             examples:
 *               ValidationError:
 *                 value:
 *                   status: error
 *                   message: "resourceName: Required"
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
 *         description: Permission zaten var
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
 *     summary: Tüm permission'ları listeler (paginated)
 *     tags: [Permission]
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
 *           default: 20
 *           minimum: 1
 *           maximum: 100
 *         description: Sayfa başına öğe sayısı
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Aranacak kelime (resourceName veya action)
 *       - in: query
 *         name: sort
 *         schema:
 *           type: string
 *           example: "(action) asc"
 *         description: Sıralama
 *       - in: query
 *         name: query
 *         schema:
 *           type: string
 *           example: "resourceName==user"
 *         description: Filtre (field==value)
 *     responses:
 *       200:
 *         description: Paginated permission listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/PermissionPageResult'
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

 * /permissions/{id}:
 *   get:
 *     summary: Permission detayını getirir
 *     tags: [Permission]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Permission ID
 *     responses:
 *       200:
 *         description: Permission detayları
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Permission'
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
 *         description: Permission bulunamadı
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
 *     summary: Permission günceller
 *     tags: [Permission]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Permission ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdatePermissionBody'
 *     responses:
 *       200:
 *         description: Permission başarıyla güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Permission'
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
 *         description: Permission bulunamadı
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
 *     summary: Permission siler
 *     tags: [Permission]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Permission ID
 *     responses:
 *       204:
 *         description: Permission başarıyla silindi (No Content)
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
 *         description: Permission bulunamadı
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
 *     CreatePermissionBody:
 *       type: object
 *       required: [resourceName, action]
 *       properties:
 *         resourceName:
 *           type: string
 *           example: "user"
 *         action:
 *           type: string
 *           example: "read"
 *     UpdatePermissionBody:
 *       type: object
 *       properties:
 *         resourceName:
 *           type: string
 *           example: "user"
 *         action:
 *           type: string
 *           example: "update"
 *     Permission:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *           example: "perm_123456"
 *         resourceName:
 *           type: string
 *           example: "user"
 *         action:
 *           type: string
 *           example: "read"
 *         createdAt:
 *           type: string
 *           format: date-time
 *           example: "2024-07-22T18:34:00.000Z"
 *         updatedAt:
 *           type: string
 *           format: date-time
 *           example: "2024-07-22T18:34:00.000Z"
 *     PermissionPageResult:
 *       type: object
 *       properties:
 *         data:
 *           type: array
 *           items:
 *             $ref: '#/components/schemas/Permission'
 *         page:
 *           type: integer
 *           example: 1
 *         size:
 *           type: integer
 *           example: 20
 *         totalItems:
 *           type: integer
 *           example: 100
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
 *           example: "resourceName: Required"
 *         details:
 *           type: object
 *           nullable: true
 */

router.post(
  '/',
  requirePermission('permission/CREATE', ['ADMIN']),
  validator(createPermissionRequestSchema),
  createPermissionHandler,
);

router.put(
  '/:id',
  requirePermission('permission/UPDATE', ['ADMIN']),
  validator(updatePermissionRequestSchema),
  updatePermissionHandler,
);

router.delete(
  '/:id',
  requirePermission('permission/DELETE', ['ADMIN']),
  validator(permissionIdParamSchema),
  deletePermissionHandler,
);

router.get(
  '/:id',
  requirePermission('permission/READ', ['ADMIN']),
  validator(permissionIdParamSchema),
  getPermissionHandler,
);

router.get(
  '/',
  requirePermission('permission/READ', ['ADMIN']),
  validator(listItemRequestSchema),
  listPermissionHandler,
);

export default router;
