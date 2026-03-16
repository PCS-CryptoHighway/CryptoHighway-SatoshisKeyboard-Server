"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const template_controller_1 = require("./template.controller");
const validator_1 = require("../../../core/middlewares/validator");
const template_schema_1 = require("./template.schema");
const schema_1 = require("../../../core/types/schema");
const permission_1 = require("../../../core/middlewares/permission");
const router = (0, express_1.Router)();
/**
 * @openapi
 * /notifications/templates:
 *   post:
 *     summary: Bildirim şablonu oluştur (Admin)
 *     tags: [NotificationTemplate]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, title, body, type]
 *             properties:
 *               name:
 *                 type: string
 *               title:
 *                 type: string
 *               body:
 *                 type: string
 *               type:
 *                 type: string
 *     responses:
 *       201:
 *         description: Şablon oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Bildirim şablonlarını listele (Admin)
 *     tags: [NotificationTemplate]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *     responses:
 *       200:
 *         description: Şablon listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.post('/', (0, validator_1.validator)(template_schema_1.createNotificationTemplateRequestSchema), (0, permission_1.requirePermission)('notification/template/CREATE', ['ADMIN']), template_controller_1.createNotificationTemplateHandler);
/**
 * @openapi
 * /notifications/templates/{id}/variants:
 *   post:
 *     summary: Şablon varyantı oluştur (Admin)
 *     tags: [NotificationTemplate]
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
 *             required: [locale, title, body]
 *             properties:
 *               locale:
 *                 type: string
 *                 example: tr
 *               title:
 *                 type: string
 *               body:
 *                 type: string
 *     responses:
 *       201:
 *         description: Varyant oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Şablon varyantlarını listele (Admin)
 *     tags: [NotificationTemplate]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Varyant listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.post('/:id/variants', (0, validator_1.validator)(template_schema_1.createNotificationTemplateVariantRequestSchema), (0, permission_1.requirePermission)('notification/template/CREATE', ['ADMIN']), template_controller_1.createNotificationTemplateVariantHandler);
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), (0, permission_1.requirePermission)('notification/template/READ', ['ADMIN']), template_controller_1.getNotificationTemplatesHandler);
/**
 * @openapi
 * /notifications/templates/{id}:
 *   get:
 *     summary: Bildirim şablonu getir (Admin)
 *     tags: [NotificationTemplate]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Şablon detayı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/:id', (0, permission_1.requirePermission)('notification/template/READ', ['ADMIN']), template_controller_1.getNotificationTemplateByIdHandler);
router.get('/:id/variants', (0, validator_1.validator)(schema_1.listItemRequestSchema), (0, permission_1.requirePermission)('notification/template/READ', ['ADMIN']), template_controller_1.getNotificationVariantTemplatesHandler);
exports.default = router;
//# sourceMappingURL=template.route.js.map