import prisma from '../../../core/config/db';
import { HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import { validate } from '../../../utils/validate';
import { SubscriptionStatus, PaymentProvider } from '@prisma/client';
import logger from '../../../core/config/logger';
import {
  createUserSubscriptionCommandSchema,
  updateUserSubscriptionCommandSchema,
} from './user-subscription.schema';

/**
 * Tüm kullanıcı aboneliklerini listeler (Admin)
 */
export const listUserSubscriptions = async (search?: string) => {
  try {
    logger.debug('userSubscription.list.start', { search });

    const where = search
      ? {
          user: {
            OR: [
              { username: { contains: search, mode: 'insensitive' as const } },
              { email: { contains: search, mode: 'insensitive' as const } },
            ],
          },
        }
      : undefined;

    const subscriptions = await prisma.userSubscription.findMany({
      where,
      include: {
        subscriptionPlan: true,
        user: {
          select: {
            id: true,
            username: true,
            email: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    logger.info('userSubscription.list.success', { count: subscriptions.length });
    return subscriptions;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UserSubscription');
  }
};

/**
 * Kullanıcıyı abone eder (manuel olarak)
 */
export const createUserSubscription = async (data: unknown) => {
  try {
    const cmd = validate(createUserSubscriptionCommandSchema, data);
    logger.debug('userSubscription.create.start', { data: cmd });

    const subscription = await prisma.$transaction(async tx => {
      // Subscription plan'ı kontrol et
      const plan = await tx.subscriptionPlan.findUnique({
        where: { id: cmd.subscriptionPlanId },
      });

      if (!plan) {
        throw new HttpError(404, 'Subscription plan not found');
      }

      // Kullanıcıyı kontrol et
      const user = await tx.user.findUnique({
        where: { id: cmd.userId },
      });

      if (!user) {
        throw new HttpError(404, 'User not found');
      }

      // Abonelik oluştur
      const subscription = await tx.userSubscription.create({
        data: {
          userId: cmd.userId,
          subscriptionPlanId: cmd.subscriptionPlanId,
          storeProductId: cmd.storeProductId,
          originalTransactionId: cmd.originalTransactionId || `manual-${Date.now()}`,
          latestTransactionId: cmd.latestTransactionId,
          platform: cmd.platform || PaymentProvider.APPLE, // Default
          status: SubscriptionStatus.ACTIVE,
          startsAt: cmd.startsAt || new Date(),
          expiresAt: cmd.expiresAt,
          isAutoRenewing: cmd.isAutoRenewing ?? false,
        },
        include: {
          subscriptionPlan: true,
        },
      });

      logger.info('userSubscription.create.success', {
        subscriptionId: subscription.id,
        userId: cmd.userId,
        planId: cmd.subscriptionPlanId,
      });

      return subscription;
    });

    return subscription;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UserSubscription');
  }
};

/**
 * Kullanıcı aboneliğini günceller
 */
export const updateUserSubscription = async (data: unknown) => {
  try {
    const cmd = validate(updateUserSubscriptionCommandSchema, data);
    logger.debug('userSubscription.update.start', { data: cmd });

    const subscription = await prisma.userSubscription.update({
      where: { id: cmd.id },
      data: {
        status: cmd.status,
        expiresAt: cmd.expiresAt,
        isAutoRenewing: cmd.isAutoRenewing,
        cancelledAt: cmd.cancelledAt,
      },
      include: {
        subscriptionPlan: {
          include: {
          },
        },
      },
    });

    logger.info('userSubscription.update.success', { subscriptionId: cmd.id });
    return subscription;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UserSubscription');
  }
};

/**
 * Kullanıcı aboneliğini iptal eder
 */
export const cancelUserSubscription = async (subscriptionId: string) => {
  try {
    logger.debug('userSubscription.cancel.start', { subscriptionId });

    const subscription = await prisma.$transaction(async tx => {
      const sub = await tx.userSubscription.findUnique({
        where: { id: subscriptionId },
        include: {
          subscriptionPlan: true,
        },
      });

      if (!sub) {
        throw new HttpError(404, 'Subscription not found');
      }

      // Aboneliği iptal et
      const updated = await tx.userSubscription.update({
        where: { id: subscriptionId },
        data: {
          status: SubscriptionStatus.CANCELED,
          cancelledAt: new Date(),
          isAutoRenewing: false,
        },
      });

      logger.info('userSubscription.cancel.success', { subscriptionId });
      return updated;
    });

    return subscription;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UserSubscription');
  }
};

