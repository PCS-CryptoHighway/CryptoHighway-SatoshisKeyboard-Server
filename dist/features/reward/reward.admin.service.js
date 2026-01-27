"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getRewardCampaigns = exports.updateRewardCampaign = exports.createRewardCampaign = void 0;
const db_1 = __importDefault(require("../../core/config/db"));
const logger_1 = __importDefault(require("../../core/config/logger"));
const problems_1 = require("../../utils/problems");
const error_1 = require("../../core/types/error");
const createRewardCampaign = async (dto) => {
    try {
        logger_1.default.info('rewardAdmin.createCampaign.start', { dto });
        const rewardsJson = dto.rewards ? JSON.parse(JSON.stringify(dto.rewards)) : undefined;
        const campaign = await db_1.default.rewardCampaign.create({
            data: {
                name: dto.name,
                type: dto.type,
                description: dto.description,
                maxParticipants: dto.maxParticipants,
                durationDays: dto.durationDays ?? 30,
                rewards: rewardsJson,
                totalPotentialRewardUsd: dto.totalPotentialRewardUsd ?? 0,
                isActive: dto.isActive ?? true,
            },
        });
        logger_1.default.info('rewardAdmin.createCampaign.success', { campaignId: campaign.id });
        return campaign;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'RewardCampaign');
    }
};
exports.createRewardCampaign = createRewardCampaign;
const updateRewardCampaign = async (dto) => {
    try {
        logger_1.default.info('rewardAdmin.updateCampaign.start', { dto });
        const rewardsJson = dto.rewards ? JSON.parse(JSON.stringify(dto.rewards)) : undefined;
        const campaign = await db_1.default.rewardCampaign.update({
            where: { id: dto.id },
            data: {
                name: dto.name,
                isActive: dto.isActive,
                maxParticipants: dto.maxParticipants,
                rewards: rewardsJson ?? undefined, // Only update if provided
                description: dto.description,
            },
        });
        logger_1.default.info('rewardAdmin.updateCampaign.success', { campaignId: campaign.id });
        return campaign;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'RewardCampaign');
    }
};
exports.updateRewardCampaign = updateRewardCampaign;
const getRewardCampaigns = async (type) => {
    return await db_1.default.rewardCampaign.findMany({
        where: type ? { type } : {},
        orderBy: { createdAt: 'desc' },
    });
};
exports.getRewardCampaigns = getRewardCampaigns;
//# sourceMappingURL=reward.admin.service.js.map