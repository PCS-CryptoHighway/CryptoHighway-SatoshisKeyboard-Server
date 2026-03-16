"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../core/middlewares/validator");
const permission_schema_1 = require("./permission.schema");
const permission_controller_1 = require("./permission.controller");
const schema_1 = require("../../core/types/schema");
const router = (0, express_1.Router)();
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
router.post('/', (0, validator_1.validator)(permission_schema_1.createPermissionRequestSchema), permission_controller_1.createPermissionHandler);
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
router.put('/:id', (0, validator_1.validator)(permission_schema_1.updatePermissionRequestSchema), permission_controller_1.updatePermissionHandler);
router.delete('/:id', (0, validator_1.validator)(permission_schema_1.permissionIdParamSchema), permission_controller_1.deletePermissionHandler);
router.get('/:id', (0, validator_1.validator)(permission_schema_1.permissionIdParamSchema), permission_controller_1.getPermissionHandler);
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), permission_controller_1.listPermissionHandler);
exports.default = router;
//# sourceMappingURL=permission.route.js.map