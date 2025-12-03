import { UserRewardStatus, NotificationTopic } from '@prisma/client';
import prisma from '../core/config/db';
import logger from '../core/config/logger';
import { prismaProblems } from '../utils/problems';
import { HttpError } from '../core/types/error';
import { sendNotificationEvent } from '../features/notification/notification.queue';

export const processDailyRewardReminders = async () => {
  try {
    const today = startOfUtcDay(new Date());
    logger.debug('reward.reminder.daily.start', { today: today.toISOString() });

    const rows = await prisma.userRewardProgress.findMany({
      where: {
        date: today,
        taskCompleted: false,
        userCampaign: {
          status: UserRewardStatus.ACTIVE,
          startDate: { lte: today },
          endDate: { gte: today },
        },
      },
      select: {
        userId: true,
        dayIndex: true,
        userCampaign: {
          select: {
            startDate: true,
            endDate: true,
          },
        },
      },
    });

    if (!rows.length) {
      logger.info('reward.reminder.daily.no_pending_users', { today: today.toISOString() });
      return 0;
    }

    // Aynı kullanıcı için birden fazla kayıt olursa, en küçük dayIndex'i seçelim
    const byUser = new Map<
      string,
      {
        dayIndex: number;
        startDate: Date;
        endDate: Date;
      }
    >();

    for (const row of rows) {
      const current = byUser.get(row.userId);
      if (!current || row.dayIndex < current.dayIndex) {
        byUser.set(row.userId, {
          dayIndex: row.dayIndex,
          startDate: row.userCampaign.startDate,
          endDate: row.userCampaign.endDate,
        });
      }
    }

    let sentCount = 0;

    for (const [userId, info] of byUser.entries()) {
      const remainingDays = Math.max(
        0,
        Math.floor(
          (startOfUtcDay(info.endDate).getTime() - today.getTime()) / (24 * 60 * 60 * 1000),
        ) + 1,
      );

      await sendNotificationEvent({
        userId,
        topic: NotificationTopic.SYSTEM,
        templateKey: 'daily_reward_reminder',
        data: {
          dayIndex: String(info.dayIndex),
          remainingDays: String(remainingDays),
        },
      });

      sentCount += 1;
    }

    logger.info('reward.reminder.daily.completed', {
      today: today.toISOString(),
      users: byUser.size,
      sentCount,
    });

    return sentCount;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'RewardDailyReminder');
  }
};

const startOfUtcDay = (d: Date) => {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
};


