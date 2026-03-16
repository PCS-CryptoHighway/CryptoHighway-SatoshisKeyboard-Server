import { validator } from '../../../core/middlewares/validator';
import { Router } from 'express';
import { createUserNotificationPreferenceRequestSchema } from './preference.schema';
import { createOrUpdateUserNotificationPreferenceHandler } from './preference.controller';
import { getUserNotificationPreferenceHandler } from './preference.controller';
import { requirePermission } from '../../../core/middlewares/permission';

const router = Router();

/**
 * @openapi
 * /notifications/preferences:
 *   post:
 *     summary: Bildirim tercihlerini güncelle
 *     tags: [NotificationPreference]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               push:
 *                 type: boolean
 *               email:
 *                 type: boolean
 *               sms:
 *                 type: boolean
 *     responses:
 *       200:
 *         description: Tercihler güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Bildirim tercihlerini getir
 *     tags: [NotificationPreference]
 *     responses:
 *       200:
 *         description: Bildirim tercihleri
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post(
  '/',
  validator(createUserNotificationPreferenceRequestSchema),
  requirePermission('notification/preference/CREATE', ['USER']),
  createOrUpdateUserNotificationPreferenceHandler,
);

router.get(
  '/',
  requirePermission('notification/preference/READ', ['USER']),
  getUserNotificationPreferenceHandler,
);

export default router;
