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
import { tryGrantEarlyUserReward } from './early-user-reward.service'; // Deprecated but kept for ref reference if needed, or remove.
import { addUserItemByCode } from '../user/item/user.item.service';

const EVENT_TO_TASK_TYPE: Record<string, RewardTaskType> = {
  SIGNAL_APPLIED: RewardTaskType.APPLY_SIGNAL_ONCE,
  ORDER_CREATED: RewardTaskType.CREATE_ORDER_AT_LEAST_N,
  USER_LOGIN: RewardTaskType.LOGIN_ONCE,
};

const grantReward = async (tx: Prisma.TransactionClient, userId: string, rewards: any) => {
  if (!rewards) return;
  const rewardList = Array.isArray(rewards) ? rewards : [rewards];

  for (const reward of rewardList) {
    if (reward.type === 'USD' || reward.type === 'PCS' || reward.type === 'GOLD') {
      await depositFunds(tx, {
        userId,
        currency: reward.type,
        amount: new Prisma.Decimal(reward.amount),
        source: 'BALANCE', // Explicitly set source
      });
    } else if (reward.type === 'ITEM') {
      await addUserItemByCode(tx, userId, reward.itemCode, reward.quantity);
    }
  }
};

const checkAndGrantFirstNUsersReward = async (userId: string) => {
  try {
    const campaigns = await prisma.rewardCampaign.findMany({
      where: {
        type: 'FIRST_N_USERS',
        isActive: true,
      },
    });

    for (const campaign of campaigns) {
      if (campaign.maxParticipants && campaign.currentParticipants >= campaign.maxParticipants) {
        continue;
      }

      await prisma.$transaction(async tx => {
        // Re-check count within transaction for safety
        const current = await tx.rewardCampaign.findUnique({
          where: { id: campaign.id },
          select: { currentParticipants: true, maxParticipants: true },
        });

        if (
          !current ||
          (current.maxParticipants && current.currentParticipants >= current.maxParticipants)
        ) {
          return;
        }

        // Check if user already got this reward (optional, based on req "if user deletes account... can get again")
        // The requirement says: "if user deletes account... can get again".
        // So we strictly check if they CURRENTLY have an active record?
        // Or we simply check keys.
        // Prisma schema `UserRewardCampaign` has unique constraints on `userId, campaignId`.
        // If the user was deleted, the `User` and cascade `UserRewardCampaign` are gone.
        // So they are treated as new.

        // However, if the user account EXISTS but just finished the campaign, that's different.
        // But here we are in "User Created" flow. Users are new.

        await tx.rewardCampaign.update({
          where: { id: campaign.id },
          data: { currentParticipants: { increment: 1 } },
        });

        await tx.userRewardCampaign.create({
          data: {
            userId,
            campaignId: campaign.id,
            status: UserRewardStatus.COMPLETED, // Instant reward
            startDate: new Date(),
            endDate: new Date(), // Instant
          },
        });

        if (campaign.rewards) {
          await grantReward(tx, userId, campaign.rewards);
        }
      });
    }
  } catch (error) {
    logger.error('reward.first_n_users.error', { userId, error });
  }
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

  await checkAndGrantFirstNUsersReward(userId);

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
