import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { prismaProblems } from '../../utils/problems';
import { HttpError } from '../../core/types/error';
import { RewardCampaignType } from '@prisma/client';
import { RewardPayload } from './reward.types';

export interface CreateRewardCampaignDto {
  name: string;
  type: RewardCampaignType;
  description?: string;
  maxParticipants?: number;
  durationDays?: number; // For NEW_USER_DAILY
  rewards?: RewardPayload[]; // For FIRST_N_USERS
  totalPotentialRewardUsd?: number;
  isActive?: boolean;
}

export interface UpdateRewardCampaignDto {
  id: string;
  name?: string;
  isActive?: boolean;
  maxParticipants?: number;
  rewards?: RewardPayload[];
  description?: string;
}

export const createRewardCampaign = async (dto: CreateRewardCampaignDto) => {
  try {
    logger.info('rewardAdmin.createCampaign.start', { dto });

    const rewardsJson = dto.rewards ? JSON.parse(JSON.stringify(dto.rewards)) : undefined;

    const campaign = await prisma.rewardCampaign.create({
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

    logger.info('rewardAdmin.createCampaign.success', { campaignId: campaign.id });
    return campaign;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'RewardCampaign');
  }
};

export const updateRewardCampaign = async (dto: UpdateRewardCampaignDto) => {
  try {
    logger.info('rewardAdmin.updateCampaign.start', { dto });

    const rewardsJson = dto.rewards ? JSON.parse(JSON.stringify(dto.rewards)) : undefined;

    const campaign = await prisma.rewardCampaign.update({
      where: { id: dto.id },
      data: {
        name: dto.name,
        isActive: dto.isActive,
        maxParticipants: dto.maxParticipants,
        rewards: rewardsJson ?? undefined, // Only update if provided
        description: dto.description,
      },
    });

    logger.info('rewardAdmin.updateCampaign.success', { campaignId: campaign.id });
    return campaign;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'RewardCampaign');
  }
};

export const getRewardCampaigns = async (type?: RewardCampaignType) => {
  return await prisma.rewardCampaign.findMany({
    where: type ? { type } : {},
    orderBy: { createdAt: 'desc' },
  });
};
