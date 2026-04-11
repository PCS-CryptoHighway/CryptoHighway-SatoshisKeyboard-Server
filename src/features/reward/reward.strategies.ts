import prisma from '../../core/config/db';
import { RewardTaskHandler } from './reward.strategy.types';

export const handleApplySignalStrategy: RewardTaskHandler = async (userId, payload, params) => {
  if (params?.requiredPair) {
    return payload.pair === params.requiredPair;
  }
  return true;
};

export const handleCreateOrderStrategy: RewardTaskHandler = async (userId, payload, params) => {
  const minOrderCount = params?.minOrderCount || 1;

  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);

  const orderCount = await prisma.deployment.count({
    where: {
      userId: userId,
      createdAt: { gte: startOfDay },
    },
  });

  return orderCount >= minOrderCount;
};
