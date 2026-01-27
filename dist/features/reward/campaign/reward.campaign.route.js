"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const reward_campaign_controller_1 = require("./reward.campaign.controller");
const validator_1 = require("../../../core/middlewares/validator");
const permission_1 = require("../../../core/middlewares/permission");
const reward_campaign_schema_1 = require("./reward.campaign.schema");
const router = (0, express_1.Router)();
router.post('/', (0, validator_1.validator)(reward_campaign_schema_1.createRewardCampaignRequestSchema), (0, permission_1.requirePermission)('reward/campaign/CREATE', ['ADMIN']), reward_campaign_controller_1.createRewardCampaignHandler);
router.put('/:id', (0, validator_1.validator)(reward_campaign_schema_1.updateRewardCampaignRequestSchema), (0, permission_1.requirePermission)('reward/campaign/UPDATE', ['ADMIN']), reward_campaign_controller_1.updateRewardCampaignHandler);
router.get('/:id', (0, permission_1.requirePermission)('reward/campaign/READ', ['ADMIN']), reward_campaign_controller_1.getRewardCampaignByIdHandler);
router.get('/', (0, permission_1.requirePermission)('reward/campaign/READ', ['ADMIN']), reward_campaign_controller_1.getRewardCampaignsHandler);
exports.default = router;
//# sourceMappingURL=reward.campaign.route.js.map