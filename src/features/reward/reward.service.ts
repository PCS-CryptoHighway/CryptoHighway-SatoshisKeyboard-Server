import { Prisma, RewardTaskType, UserRewardStatus } from '@prisma/client';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { prismaProblems } from '../../utils/problems';
import { HttpError } from '../../core/types/error';
import { RewardEventPayload } from './reward.types';
import { createUserRewardCampaignForUser } from './campaign/reward.campaign.service';
import { depositFunds } from '../wallet/wallet.service';

export const handleRewardEvent = async (payload: RewardEventPayload) => {
  try {
    logger.debug('reward.event.handle.start', { payload });
    switch (payload.type) {
      case 'USER_CREATED':
        await handleUserCreated(payload.userId);
        break;
      case 'SIGNAL_APPLIED':
        await handleSignalApplied(payload.userId);
        break;
      case 'USER_LOGIN':
      case 'ORDER_CREATED':
      default:
        // Henüz bu event tipleri için görev tanımı yok, sessizce yutuyoruz
        logger.debug('reward.event.unhandled_type', { type: payload.type });
        break;
    }
    logger.debug('reward.event.handle.success', { payload });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'RewardEvent');
  }
};

const handleUserCreated = async (userId: string) => {
  await createUserRewardCampaignForUser(userId);
};

const handleSignalApplied = async (userId: string) => {
  const now = new Date();
  const today = startOfUtcDay(now);

  const userCampaign = await prisma.userRewardCampaign.findFirst({
    where: {
      userId,
      status: UserRewardStatus.ACTIVE,
      startDate: { lte: today },
      endDate: { gte: today },
    },
  });
  if (!userCampaign) {
    logger.debug('reward.signalApplied.skip_no_active_user_campaign', { userId });
    return;
  }

  const progress = await prisma.userRewardProgress.findFirst({
    where: {
      userId,
      campaignId: userCampaign.campaignId,
      date: today,
    },
  });
  if (!progress) {
    logger.warn('reward.signalApplied.no_progress_for_today', {
      userId,
      campaignId: userCampaign.campaignId,
      today: today.toISOString(),
    });
    return;
  }

  if (progress.completedAt || progress.claimedAt) {
    logger.debug('reward.signalApplied.already_completed', {
      userId,
      campaignId: userCampaign.campaignId,
      dayIndex: progress.dayIndex,
    });
    return;
  }

  const task = await prisma.rewardDailyTask.findFirst({
    where: {
      campaignId: userCampaign.campaignId,
      dayIndex: progress.dayIndex,
    },
  });

  if (!task) {
    logger.warn('reward.signalApplied.no_task_for_day', {
      campaignId: userCampaign.campaignId,
      dayIndex: progress.dayIndex,
    });
    return;
  }

  if (task.taskType !== RewardTaskType.APPLY_SIGNAL_ONCE) {
    logger.debug('reward.signalApplied.task_type_mismatch', {
      taskType: task.taskType,
      expected: RewardTaskType.APPLY_SIGNAL_ONCE,
    });
    return;
  }

  const rewardAmount = task.rewardUsd as Prisma.Decimal;

  await prisma.$transaction(async tx => {
    const fresh = await tx.userRewardProgress.findUnique({
      where: { id: progress.id },
      select: {
        id: true,
        completedAt: true,
        claimedAt: true,
      },
    });
    if (!fresh || fresh.completedAt || fresh.claimedAt) {
      return;
    }

    const nowTx = new Date();

    await tx.userRewardProgress.update({
      where: { id: progress.id },
      data: {
        taskCompleted: true,
        completedAt: nowTx,
        claimedAt: nowTx,
        claimedAmountUsd: rewardAmount,
      },
    });

    await depositFunds(tx, {
      userId,
      currency: 'USD',
      amount: rewardAmount,
    });
  });

  logger.info('reward.signalApplied.reward_granted', {
    userId,
    campaignId: userCampaign.campaignId,
    dayIndex: progress.dayIndex,
    rewardAmount: rewardAmount.toString(),
  });
};

const startOfUtcDay = (d: Date) => {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
};


