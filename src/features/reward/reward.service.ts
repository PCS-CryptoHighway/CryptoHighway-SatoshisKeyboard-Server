import { Prisma, RewardTaskType, UserRewardStatus, NotificationTopic } from '@prisma/client';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { prismaProblems } from '../../utils/problems';
import { HttpError } from '../../core/types/error';
import { RewardEventPayload } from './reward.types';
import { createUserRewardCampaignForUser } from './campaign/reward.campaign.service';
import { depositFunds } from '../wallet/wallet.service';
import { REWARD_TASK_STRATEGIES } from './reward.strategy.map';
import { sendNotificationEvent } from '../notification/notification.queue';
import { tryGrantEarlyUserReward } from './early-user-reward.service';

const EVENT_TO_TASK_TYPE: Record<string, RewardTaskType> = {
  SIGNAL_APPLIED: RewardTaskType.APPLY_SIGNAL_ONCE,
  ORDER_CREATED: RewardTaskType.CREATE_ORDER_AT_LEAST_N,
  USER_LOGIN: RewardTaskType.LOGIN_ONCE,
};

export const handleRewardEvent = async (payload: RewardEventPayload) => {
  try {
    logger.debug('reward.event.handle.start', { payload });

    if (payload.type === 'USER_CREATED') {
      await handleUserCreated(payload.userId);
      return;
    }

    const targetTaskType = EVENT_TO_TASK_TYPE[payload.type];

    if (!targetTaskType) {
      logger.debug('reward.event.unhandled_type_mapping', { type: payload.type });
      return;
    }

    await processRewardTask(payload.userId, targetTaskType, payload);

    logger.debug('reward.event.handle.success', { payload });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'RewardEvent');
  }
};

const handleUserCreated = async (userId: string) => {
  await createUserRewardCampaignForUser(userId);

  await tryGrantEarlyUserReward(userId).catch(error => {
    logger.error('earlyUserReward.error', { userId, error });
  });

  await sendNotificationEvent({
    userId,
    topic: NotificationTopic.SYSTEM,
    templateKey: 'daily_reward_welcome',
  });
};

const processRewardTask = async (
  userId: string,
  requiredTaskType: RewardTaskType,
  payload: any,
) => {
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
    logger.debug('reward.process.skip_no_active_campaign', { userId });
    throw new Error('User campaign not found yet, retrying...');
  }

  const progress = await prisma.userRewardProgress.findFirst({
    where: {
      userId,
      campaignId: userCampaign.campaignId,
      date: today,
    },
  });

  if (!progress) {
    logger.warn('reward.process.no_progress_for_today', { userId, today });
    return;
  }

  if (progress.completedAt || progress.claimedAt) {
    return;
  }

  const task = await prisma.rewardDailyTask.findFirst({
    where: {
      campaignId: userCampaign.campaignId,
      dayIndex: progress.dayIndex,
    },
  });

  if (!task) {
    logger.warn('reward.process.no_task_defined', {
      campaignId: userCampaign.campaignId,
      dayIndex: progress.dayIndex,
    });
    return;
  }

  if (task.taskType !== requiredTaskType) {
    logger.debug('reward.process.task_mismatch', {
      todayTask: task.taskType,
      eventTriggered: requiredTaskType,
    });
    return;
  }

  const handler = REWARD_TASK_STRATEGIES[task.taskType];

  if (!handler) {
    logger.error(`Strategy handler not found for type: ${task.taskType}`);
    return;
  }

  const isSuccess = await handler(userId, payload, task.taskParams);

  if (!isSuccess) {
    return;
  }

  const rewardAmount = task.rewardUsd as Prisma.Decimal;

  await prisma.$transaction(async tx => {
    const fresh = await tx.userRewardProgress.findUnique({
      where: { id: progress.id },
      select: { completedAt: true, claimedAt: true },
    });

    if (!fresh || fresh.completedAt || fresh.claimedAt) return;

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

  logger.info('reward.process.success', {
    userId,
    dayIndex: progress.dayIndex,
    amount: rewardAmount.toString(),
    taskType: task.taskType,
  });

  // Görev başarıyla tamamlandıktan sonra claim bildirimi gönder
  await sendNotificationEvent({
    userId,
    topic: NotificationTopic.SYSTEM,
    templateKey: 'daily_reward_claim',
    data: {
      dayIndex: String(progress.dayIndex),
      amountUsd: rewardAmount.toString(),
    },
  });
};

const startOfUtcDay = (d: Date) => {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
};
