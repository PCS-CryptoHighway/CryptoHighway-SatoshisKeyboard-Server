import { RewardCampaignType, RewardTaskType } from '@prisma/client';

export type RewardEventType = 'USER_CREATED' | 'USER_LOGIN' | 'SIGNAL_APPLIED' | 'ORDER_CREATED';

export type RewardEventPayload = {
  type: RewardEventType;
  userId: string;
  meta?: Record<string, any>;
};

export type CreateRewardCampaignTaskInput = {
  dayIndex?: number;
  taskType?: RewardTaskType;
  rewardUsd?: unknown;
  taskParams?: Record<string, unknown>;
};

export type CreateRewardCampaignInput = {
  name: string;
  durationDays?: number;
  type?: RewardCampaignType;
  tasks?: CreateRewardCampaignTaskInput[];
};


