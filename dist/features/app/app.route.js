"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.appInfoProtectedRouter = exports.appInfoPublicRouter = void 0;
const express_1 = require("express");
const validator_1 = require("../../core/middlewares/validator");
const permission_1 = require("../../core/middlewares/permission");
const app_schema_1 = require("./app.schema");
const app_controller_1 = require("./app.controller");
const publicRouter = (0, express_1.Router)();
exports.appInfoPublicRouter = publicRouter;
/**
 * @openapi
 * /app-info/{platform}:
 *   get:
 *     summary: Platform için uygulama bilgilerini getir
 *     tags: [AppInfo]
 *     security: []
 *     parameters:
 *       - in: path
 *         name: platform
 *         required: true
 *         schema:
 *           type: string
 *           enum: [ios, android]
 *     responses:
 *       200:
 *         description: Uygulama bilgileri
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *       404:
 *         description: Platform bulunamadı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
publicRouter.get('/:platform', (0, validator_1.validator)(app_schema_1.getAppInfoByPlatformRequestSchema), app_controller_1.getAppInfoByPlatformHandler);
const protectedRouter = (0, express_1.Router)();
exports.appInfoProtectedRouter = protectedRouter;
/**
 * @openapi
 * /app-info:
 *   post:
 *     summary: Uygulama bilgisi oluştur (Admin)
 *     tags: [AppInfo]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [platform, currentVersion, minimumVersion]
 *             properties:
 *               platform:
 *                 type: string
 *                 enum: [ios, android]
 *               currentVersion:
 *                 type: string
 *               minimumVersion:
 *                 type: string
 *               updateUrl:
 *                 type: string
 *     responses:
 *       201:
 *         description: Oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *       401:
 *         description: Yetkisiz
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
protectedRouter.post('/', (0, permission_1.requirePermission)('appInfo/CREATE', ['ADMIN']), (0, validator_1.validator)(app_schema_1.createAppInfoRequestSchema), app_controller_1.createAppInfoHandler);
/**
 * @openapi
 * /app-info/{platform}:
 *   put:
 *     summary: Uygulama bilgisini güncelle (Admin)
 *     tags: [AppInfo]
 *     parameters:
 *       - in: path
 *         name: platform
 *         required: true
 *         schema:
 *           type: string
 *           enum: [ios, android]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               currentVersion:
 *                 type: string
 *               minimumVersion:
 *                 type: string
 *               updateUrl:
 *                 type: string
 *     responses:
 *       200:
 *         description: Güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *       401:
 *         description: Yetkisiz
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
protectedRouter.put('/:platform', (0, permission_1.requirePermission)('appInfo/UPDATE', ['ADMIN']), (0, validator_1.validator)(app_schema_1.updateAppInfoRequestSchema), app_controller_1.updateAppInfoHandler);
//# sourceMappingURL=app.route.js.map