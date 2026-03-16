import { Router } from 'express';
import {
  createNotificationCampaignHandler,
  executeNotificationCampaignHandler,
  getNotificationCampaignByIdHandler,
  getNotificationCampaignsHandler,
  getNotificationCampaignRunsHandler,
  updateNotificationCampaignHandler,
} from './campaign.controller';
import { requirePermission } from '../../../core/middlewares/permission';
import { validator } from '../../../core/middlewares/validator';
import {
  createNotificationCampaignRequestSchema,
  updateNotificationCampaignRequestSchema,
} from './campaign.schema';

const router = Router();

/**
 * @openapi
 * /notifications/campaigns:
 *   post:
 *     summary: Bildirim kampanyası oluştur (Admin)
 *     tags: [NotificationCampaign]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, templateId]
 *             properties:
 *               name:
 *                 type: string
 *               templateId:
 *                 type: string
 *               audience:
 *                 type: object
 *               scheduledAt:
 *                 type: string
 *                 format: date-time
 *     responses:
 *       201:
 *         description: Kampanya oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Bildirim kampanyalarını listele (Admin)
 *     tags: [NotificationCampaign]
 *     responses:
 *       200:
 *         description: Kampanya listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post(
  '/',
  validator(createNotificationCampaignRequestSchema),
  requirePermission('notification/campaign/CREATE', ['ADMIN']),
  createNotificationCampaignHandler,
);

/**
 * @openapi
 * /notifications/campaigns/runs:
 *   get:
 *     summary: Kampanya çalışma logları (Admin)
 *     tags: [NotificationCampaign]
 *     responses:
 *       200:
 *         description: Kampanya çalışma listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get(
  '/runs',
  requirePermission('notification/campaign/READ', ['ADMIN']),
  getNotificationCampaignRunsHandler,
);

/**
 * @openapi
 * /notifications/campaigns/{id}:
 *   get:
 *     summary: Bildirim kampanyası getir (Admin)
 *     tags: [NotificationCampaign]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Kampanya detayı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   put:
 *     summary: Bildirim kampanyası güncelle (Admin)
 *     tags: [NotificationCampaign]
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
 *               templateId:
 *                 type: string
 *               scheduledAt:
 *                 type: string
 *                 format: date-time
 *     responses:
 *       200:
 *         description: Güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get(
  '/:id',
  requirePermission('notification/campaign/READ', ['ADMIN']),
  getNotificationCampaignByIdHandler,
);
router.get(
  '/',
  requirePermission('notification/campaign/READ', ['ADMIN']),
  getNotificationCampaignsHandler,
);
router.put(
  '/:id',
  validator(updateNotificationCampaignRequestSchema),
  requirePermission('notification/campaign/UPDATE', ['ADMIN']),
  updateNotificationCampaignHandler,
);

/**
 * @openapi
 * /notifications/campaigns/{id}/execute:
 *   post:
 *     summary: Kampanyayı çalıştır (Admin)
 *     tags: [NotificationCampaign]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Kampanya çalıştırıldı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post(
  '/:id/execute',
  requirePermission('notification/campaign/EXECUTE', ['ADMIN']),
  executeNotificationCampaignHandler,
);

export default router;
