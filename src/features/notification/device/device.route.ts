import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import { createDeviceTokenSchema } from './device.schema';
import {
  createDeviceTokenHandler,
  getActiveDeviceTokensHandler,
  revokeDeviceTokenHandler,
} from './device.controller';
import { requirePermission } from '../../../core/middlewares/permission';

const router = Router();

/**
 * @openapi
 * /notifications/devices/register:
 *   post:
 *     summary: Cihaz token'ı kaydet
 *     tags: [NotificationDevice]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [token, platform]
 *             properties:
 *               token:
 *                 type: string
 *               platform:
 *                 type: string
 *                 enum: [IOS, ANDROID, WEB]
 *     responses:
 *       201:
 *         description: Token kaydedildi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post(
  '/register',
  validator(createDeviceTokenSchema),
  requirePermission('notification/device/CREATE', ['USER']),
  createDeviceTokenHandler,
);

/**
 * @openapi
 * /notifications/devices:
 *   get:
 *     summary: Aktif cihaz tokenlarını listele
 *     tags: [NotificationDevice]
 *     responses:
 *       200:
 *         description: Cihaz listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get(
  '/',
  requirePermission('notification/device/READ', ['USER']),
  getActiveDeviceTokensHandler,
);

/**
 * @openapi
 * /notifications/devices/{id}:
 *   delete:
 *     summary: Cihaz tokenını iptal et
 *     tags: [NotificationDevice]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Token iptal edildi
 */
router.delete(
  '/:id',
  requirePermission('notification/device/DELETE', ['USER']),
  revokeDeviceTokenHandler,
);

export default router;
