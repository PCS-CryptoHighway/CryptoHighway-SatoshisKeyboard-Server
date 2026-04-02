import { HttpError } from '../../../core/types/error';
import { validate } from '../../../utils/validate';
import { createUserNotificationPreferenceCommandSchema } from './preference.schema';
import { prismaProblems } from '../../../utils/problems';
import prisma from '../../../core/config/db';
import { NotificationTopic, Prisma } from '@prisma/client';

export const createOrUpdateUserNotificationPreference = async (data: unknown) => {
  try {
    const parsed = validate(createUserNotificationPreferenceCommandSchema, data);
    const result = await prisma.userNotificationPreference.upsert({
      where: { userId: parsed.userId },
      create: parsed,
      update: parsed,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UserNotificationPreference');
  }
};

export const getUserNotificationPreference = async (userId: string) => {
  try {
    const result = await prisma.userNotificationPreference.findUnique({
      where: { userId },
    });
    if (!result)
      return await createOrUpdateUserNotificationPreference({
        userId: userId,
        pushEnabled: true,
        locale: 'tr-TR',
        timezone: 'Europe/Istanbul',
        allowedTopics: [
          NotificationTopic.SYSTEM,
          NotificationTopic.MARKETPLACE,
          NotificationTopic.TRADE,
          NotificationTopic.MARKETING,
          NotificationTopic.SOCIAL,
          NotificationTopic.SIGNAL,
        ],
      });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UserNotificationPreference');
  }
};

export const checkUserNotificationPreference = async (
  userId: string,
  preference: NotificationTopic,
) => {
  try {
    const result = await prisma.userNotificationPreference.findUnique({
      where: { userId },
    });
    // SIGNAL topic can never be disabled
    if (preference === NotificationTopic.SIGNAL) return true;

    if (!result) {
      await createOrUpdateUserNotificationPreference({
        userId: userId,
        pushEnabled: true,
        locale: 'tr-TR',
        timezone: 'Europe/Istanbul',
        allowedTopics: [
          NotificationTopic.SYSTEM,
          NotificationTopic.MARKETPLACE,
          NotificationTopic.TRADE,
          NotificationTopic.MARKETING,
          NotificationTopic.SOCIAL,
          NotificationTopic.SIGNAL,
        ],
      });
      return true;
    }
    const isAllowed = result.allowedTopics.includes(preference);
    return isAllowed;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UserNotificationPreference');
  }
};

type GetEligibleUserIdsForCampaignPayload = {
  includeTopics: NotificationTopic[];
  excludeTopics: NotificationTopic[];
};

export const getEligibleUserIdsForCampaign = async (
  payload: GetEligibleUserIdsForCampaignPayload,
) => {
  const whereClause: Prisma.UserNotificationPreferenceWhereInput = {
    pushEnabled: true,
  };
  if (payload.includeTopics && payload.includeTopics.length > 0) {
    whereClause.allowedTopics = {
      hasSome: payload.includeTopics,
    };
  }
  if (payload.excludeTopics && payload.excludeTopics.length > 0) {
    whereClause.NOT = {
      allowedTopics: {
        hasSome: payload.excludeTopics,
      },
    };
  }
  try {
    const preferences = await prisma.userNotificationPreference.findMany({
      where: whereClause,
      select: {
        userId: true,
      },
    });
    return preferences.map(p => p.userId);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UserNotificationPreference');
  }
};
