import { Router } from 'express';
import { validator } from '../../core/middlewares/validator';
import { requirePermission } from '../../core/middlewares/permission';
import {
  createAppInfoRequestSchema,
  updateAppInfoRequestSchema,
  getAppInfoByPlatformRequestSchema,
} from './app.schema';
import {
  createAppInfoHandler,
  updateAppInfoHandler,
  getAppInfoByPlatformHandler,
} from './app.controller';

const publicRouter = Router();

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
publicRouter.get(
  '/:platform',
  validator(getAppInfoByPlatformRequestSchema),
  getAppInfoByPlatformHandler,
);

const protectedRouter = Router();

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
protectedRouter.post(
  '/',
  requirePermission('appInfo/CREATE', ['ADMIN']),
  validator(createAppInfoRequestSchema),
  createAppInfoHandler,
);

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
protectedRouter.put(
  '/:platform',
  requirePermission('appInfo/UPDATE', ['ADMIN']),
  validator(updateAppInfoRequestSchema),
  updateAppInfoHandler,
);

export { publicRouter as appInfoPublicRouter, protectedRouter as appInfoProtectedRouter };
