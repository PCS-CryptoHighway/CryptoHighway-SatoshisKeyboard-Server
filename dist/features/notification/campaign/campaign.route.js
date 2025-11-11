"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const campaign_controller_1 = require("./campaign.controller");
const permission_1 = require("../../../core/middlewares/permission");
const validator_1 = require("../../../core/middlewares/validator");
const campaign_schema_1 = require("./campaign.schema");
const router = (0, express_1.Router)();
router.post('/', (0, validator_1.validator)(campaign_schema_1.createNotificationCampaignRequestSchema), (0, permission_1.requirePermission)('notification/campaign/CREATE', ['ADMIN']), campaign_controller_1.createNotificationCampaignHandler);
router.get('/runs', (0, permission_1.requirePermission)('notification/campaign/READ', ['ADMIN']), campaign_controller_1.getNotificationCampaignRunsHandler);
router.get('/:id', (0, permission_1.requirePermission)('notification/campaign/READ', ['ADMIN']), campaign_controller_1.getNotificationCampaignByIdHandler);
router.get('/', (0, permission_1.requirePermission)('notification/campaign/READ', ['ADMIN']), campaign_controller_1.getNotificationCampaignsHandler);
router.put('/:id', (0, validator_1.validator)(campaign_schema_1.updateNotificationCampaignRequestSchema), (0, permission_1.requirePermission)('notification/campaign/UPDATE', ['ADMIN']), campaign_controller_1.updateNotificationCampaignHandler);
router.post('/:id/execute', (0, permission_1.requirePermission)('notification/campaign/EXECUTE', ['ADMIN']), campaign_controller_1.executeNotificationCampaignHandler);
exports.default = router;
//# sourceMappingURL=campaign.route.js.map