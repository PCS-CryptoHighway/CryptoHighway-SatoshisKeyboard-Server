"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const campaign_controller_1 = require("./campaign.controller");
const permission_1 = require("../../../core/middlewares/permission");
const validator_1 = require("../../../core/middlewares/validator");
const campaign_schema_1 = require("./campaign.schema");
const router = (0, express_1.Router)();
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
router.post('/', (0, validator_1.validator)(campaign_schema_1.createNotificationCampaignRequestSchema), (0, permission_1.requirePermission)('notification/campaign/CREATE', ['ADMIN']), campaign_controller_1.createNotificationCampaignHandler);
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
router.get('/runs', (0, permission_1.requirePermission)('notification/campaign/READ', ['ADMIN']), campaign_controller_1.getNotificationCampaignRunsHandler);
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
router.get('/:id', (0, permission_1.requirePermission)('notification/campaign/READ', ['ADMIN']), campaign_controller_1.getNotificationCampaignByIdHandler);
router.get('/', (0, permission_1.requirePermission)('notification/campaign/READ', ['ADMIN']), campaign_controller_1.getNotificationCampaignsHandler);
router.put('/:id', (0, validator_1.validator)(campaign_schema_1.updateNotificationCampaignRequestSchema), (0, permission_1.requirePermission)('notification/campaign/UPDATE', ['ADMIN']), campaign_controller_1.updateNotificationCampaignHandler);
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
router.post('/:id/execute', (0, permission_1.requirePermission)('notification/campaign/EXECUTE', ['ADMIN']), campaign_controller_1.executeNotificationCampaignHandler);
exports.default = router;
//# sourceMappingURL=campaign.route.js.map