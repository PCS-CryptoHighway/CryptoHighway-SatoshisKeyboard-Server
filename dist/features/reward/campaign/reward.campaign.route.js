"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const reward_campaign_controller_1 = require("./reward.campaign.controller");
const validator_1 = require("../../../core/middlewares/validator");
const permission_1 = require("../../../core/middlewares/permission");
const reward_campaign_schema_1 = require("./reward.campaign.schema");
const router = (0, express_1.Router)();
/**
 * @openapi
 * /rewards/campaigns:
 *   post:
 *     summary: Ödül kampanyası oluştur (Admin)
 *     tags: [RewardCampaign]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, type]
 *             properties:
 *               name:
 *                 type: string
 *               type:
 *                 type: string
 *               rewards:
 *                 type: array
 *                 items:
 *                   type: object
 *               conditions:
 *                 type: object
 *     responses:
 *       201:
 *         description: Kampanya oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Ödül kampanyalarını listele (Admin)
 *     tags: [RewardCampaign]
 *     responses:
 *       200:
 *         description: Kampanya listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/', (0, validator_1.validator)(reward_campaign_schema_1.createRewardCampaignRequestSchema), (0, permission_1.requirePermission)('reward/campaign/CREATE', ['ADMIN']), reward_campaign_controller_1.createRewardCampaignHandler);
/**
 * @openapi
 * /rewards/campaigns/{id}:
 *   put:
 *     summary: Ödül kampanyası güncelle (Admin)
 *     tags: [RewardCampaign]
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
 *               rewards:
 *                 type: array
 *                 items:
 *                   type: object
 *               conditions:
 *                 type: object
 *     responses:
 *       200:
 *         description: Güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Ödül kampanyası getir (Admin)
 *     tags: [RewardCampaign]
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
 */
router.put('/:id', (0, validator_1.validator)(reward_campaign_schema_1.updateRewardCampaignRequestSchema), (0, permission_1.requirePermission)('reward/campaign/UPDATE', ['ADMIN']), reward_campaign_controller_1.updateRewardCampaignHandler);
router.get('/:id', (0, permission_1.requirePermission)('reward/campaign/READ', ['ADMIN']), reward_campaign_controller_1.getRewardCampaignByIdHandler);
router.get('/', (0, permission_1.requirePermission)('reward/campaign/READ', ['ADMIN']), reward_campaign_controller_1.getRewardCampaignsHandler);
exports.default = router;
//# sourceMappingURL=reward.campaign.route.js.map