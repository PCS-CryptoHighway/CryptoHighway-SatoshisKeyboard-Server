"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getRewardCampaignsHandler = exports.getRewardCampaignByIdHandler = exports.updateRewardCampaignHandler = exports.createRewardCampaignHandler = void 0;
const schema_1 = require("../../../core/types/schema");
const reward_campaign_service_1 = require("./reward.campaign.service");
const createRewardCampaignHandler = async (req, res, next) => {
    try {
        const result = await (0, reward_campaign_service_1.createRewardCampaign)(req.body);
        res.status(201).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.createRewardCampaignHandler = createRewardCampaignHandler;
const updateRewardCampaignHandler = async (req, res, next) => {
    try {
        const result = await (0, reward_campaign_service_1.updateRewardCampaign)({ id: req.params.id, ...req.body });
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.updateRewardCampaignHandler = updateRewardCampaignHandler;
const getRewardCampaignByIdHandler = async (req, res, next) => {
    try {
        const result = await (0, reward_campaign_service_1.getRewardCampaignById)(req.params.id);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.getRewardCampaignByIdHandler = getRewardCampaignByIdHandler;
const getRewardCampaignsHandler = async (req, res, next) => {
    try {
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, reward_campaign_service_1.getRewardCampaigns)(query);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.getRewardCampaignsHandler = getRewardCampaignsHandler;
//# sourceMappingURL=reward.campaign.controller.js.map