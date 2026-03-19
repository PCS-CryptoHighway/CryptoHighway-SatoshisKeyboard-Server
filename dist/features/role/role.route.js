"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../core/middlewares/validator");
const schema_1 = require("../../core/types/schema");
const role_schema_1 = require("./role.schema");
const role_controller_1 = require("./role.controller");
const permission_1 = require("../../core/middlewares/permission");
const router = (0, express_1.Router)();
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
router.post('/', (0, permission_1.requirePermission)('role/CREATE', ['ADMIN']), (0, validator_1.validator)(role_schema_1.createRoleRequestSchema), role_controller_1.createRoleHandler);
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
router.put('/:id', (0, permission_1.requirePermission)('role/UPDATE', ['ADMIN']), (0, validator_1.validator)(role_schema_1.updateRoleRequestSchema), role_controller_1.updateRoleHandler);
router.delete('/:id', (0, permission_1.requirePermission)('role/DELETE', ['ADMIN']), (0, validator_1.validator)(role_schema_1.deleteRoleRequestSchema), role_controller_1.deleteRoleHandler);
router.get('/:id', (0, permission_1.requirePermission)('role/READ', ['ADMIN']), (0, validator_1.validator)(role_schema_1.getRoleRequestSchema), role_controller_1.getRoleHandler);
router.get('/', (0, permission_1.requirePermission)('role/READ', ['ADMIN']), (0, validator_1.validator)(schema_1.listItemRequestSchema), role_controller_1.listRoleHandler);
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
router.post('/assign', (0, permission_1.requirePermission)('role/ASSIGN', ['SUPER_ADMIN']), (0, validator_1.validator)(role_schema_1.assignRoleRequestSchema), role_controller_1.assignRoleHandler);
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
router.post('/remove', (0, permission_1.requirePermission)('role/ASSIGN', ['SUPER_ADMIN']), (0, validator_1.validator)(role_schema_1.removeRoleRequestSchema), role_controller_1.removeRoleHandler);
router.post('/:id/permissions', (0, permission_1.requirePermission)('role/UPDATE', ['ADMIN']), (0, validator_1.validator)(role_schema_1.addRolePermissionsRequestSchema), role_controller_1.addRolePermissionsHandler);
router.delete('/:id/permissions', (0, permission_1.requirePermission)('role/UPDATE', ['ADMIN']), (0, validator_1.validator)(role_schema_1.deleteRolePermissionsRequestSchema), role_controller_1.deleteRolePermissionsHandler);
exports.default = router;
//# sourceMappingURL=role.route.js.map