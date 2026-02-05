import { SubscriptionStatus, PaymentProvider } from '@prisma/client';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import prisma from '../../core/config/db';
import storeProviderService from '../store-provider';
import logger from '../../core/config/logger';

// ---------- APPLE TYPES & HELPERS ----------

type AppleNotificationPayload = {
  notificationType: string;
  data: {
    signedTransactionInfo: string;
    signedRenewalInfo?: string;
  };
};

type AppleTransactionInfo = {
  originalTransactionId: string;
  expiresDate?: string | number;
};

type AppleRenewalInfo = {
  autoRenewStatus: number; // 1 = on, 0 = off
};

function parseAppleJwt<T = any>(token: string): T {
  const parts = token.split('.');
  if (parts.length < 2) throw new Error('Invalid JWT');

  const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
  const jsonPayload = Buffer.from(base64, 'base64').toString('utf8');

  return JSON.parse(jsonPayload) as T;
}

// ---------- APPLE WEBHOOK ----------

export const processAppleWebhook = async (body: { signedPayload: string }) => {
  try {
    const decodedPayload = parseAppleJwt<AppleNotificationPayload>(body.signedPayload);

    const transactionInfo = parseAppleJwt<AppleTransactionInfo>(
      decodedPayload.data.signedTransactionInfo,
    );

    const { originalTransactionId, expiresDate } = transactionInfo;

    const newExpiresAt = expiresDate ? new Date(Number(expiresDate)) : new Date();

    switch (decodedPayload.notificationType) {
      case 'DID_RENEW':
      case 'SUBSCRIBED':
        await updateSubscriptionStatus(
          originalTransactionId,
          SubscriptionStatus.ACTIVE,
          newExpiresAt,
        );
        break;

      case 'DID_CHANGE_RENEWAL_STATUS': {
        const renewalInfo = parseAppleJwt<AppleRenewalInfo>(decodedPayload.data.signedRenewalInfo!);
        const isAutoRenewOn = renewalInfo.autoRenewStatus === 1;
        await updateAutoRenewStatus(originalTransactionId, isAutoRenewOn);
        break;
      }

      case 'EXPIRED':
      case 'DID_FAIL_TO_RENEW':
        await updateSubscriptionStatus(
          originalTransactionId,
          SubscriptionStatus.EXPIRED,
          newExpiresAt,
        );
        break;

      case 'REVOKE':
        await updateSubscriptionStatus(
          originalTransactionId,
          SubscriptionStatus.CANCELED,
          new Date(),
        );
        break;
    }

    return { success: true };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'WebhookApple');
  }
};

// ---------- GOOGLE WEBHOOK (GERÇEK PLAY API ENTEGRE) ----------

type GooglePubSubBody = {
  message: {
    data: string; // base64
    messageId?: string;
    publishTime?: string;
  };
  subscription?: string;
};

type GoogleSubscriptionNotification = {
  version: string;
  packageName: string;
  eventTimeMillis: string;
  subscriptionNotification?: {
    version: string;
    notificationType: number;
    purchaseToken: string;
    subscriptionId: string;
  };
};

export const processGoogleWebhook = async (body: GooglePubSubBody) => {
  try {
    const dataBuffer = Buffer.from(body.message.data, 'base64');
    const dataJson = JSON.parse(dataBuffer.toString('utf-8')) as GoogleSubscriptionNotification;

    const { subscriptionNotification } = dataJson;
    if (!subscriptionNotification) return;

    const { notificationType, purchaseToken, subscriptionId } = subscriptionNotification;

    const subDetails = await storeProviderService.getSubscriptionDetails(
      PaymentProvider.GOOGLE,
      purchaseToken,
      subscriptionId,
    );

    if (!subDetails) {
      return;
    }

    const originalTransactionId = subDetails.orderId || purchaseToken;
    const newExpiresAt = new Date(subDetails.expiryTimeMillis);
    const isAutoRenewing = subDetails.autoRenewing;

    switch (notificationType) {
      case 2:
      case 4:
        await updateSubscriptionStatus(
          originalTransactionId,
          SubscriptionStatus.ACTIVE,
          newExpiresAt,
        );
        await updateAutoRenewStatus(originalTransactionId, isAutoRenewing);
        break;

      case 3:
        await updateAutoRenewStatus(originalTransactionId, false);
        break;

      case 5:
      case 6:
        await updateSubscriptionStatus(
          originalTransactionId,
          SubscriptionStatus.PAST_DUE,
          newExpiresAt,
        );
        await updateAutoRenewStatus(originalTransactionId, isAutoRenewing);
        break;

      case 12:
      case 13:
        await updateSubscriptionStatus(
          originalTransactionId,
          SubscriptionStatus.EXPIRED,
          newExpiresAt,
        );
        await updateAutoRenewStatus(originalTransactionId, isAutoRenewing);
        break;

      default:
        break;
    }

    return { success: true };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'WebhookGoogle');
  }
};

/**
 * Webhook'lardan yeni abonelik oluşturur veya mevcut aboneliği günceller
 */
async function createOrUpdateSubscription(
  userId: string,
  storeProductId: string,
  originalTransactionId: string,
  status: SubscriptionStatus,
  expiresAt: Date,
  platform: PaymentProvider,
  isAutoRenewing: boolean,
) {
  // Store product'tan subscription plan'ı bul
  const storeProduct = await prisma.storeProduct.findUnique({
    where: { id: storeProductId },
    include: {
      subscriptionPlans: true,
    },
  });

  if (!storeProduct || storeProduct.subscriptionPlans.length === 0) {
    logger.warn('subscription.createOrUpdate.noPlan', { storeProductId, userId });
    return null;
  }

  const subscriptionPlan = storeProduct.subscriptionPlans[0]; // İlk plan'ı kullan

  // Mevcut aboneliği kontrol et
  const existing = await prisma.userSubscription.findUnique({
    where: { originalTransactionId },
    include: {
      subscriptionPlan: true,
    },
  });

  if (existing) {
    // Mevcut aboneliği güncelle
    return await updateSubscriptionStatus(originalTransactionId, status, expiresAt);
  }

  // Yeni abonelik oluştur
  return await prisma.$transaction(async tx => {
    const subscription = await tx.userSubscription.create({
      data: {
        userId,
        subscriptionPlanId: subscriptionPlan.id,
        storeProductId,
        originalTransactionId,
        latestTransactionId: originalTransactionId,
        platform,
        status,
        startsAt: new Date(),
        expiresAt,
        isAutoRenewing,
      },
      include: {
        subscriptionPlan: true,
      },
    });

    // Rol ataması (sadece ACTIVE durumda)
    const roleToAssignId = subscriptionPlan.roleToAssignId;
    if (roleToAssignId && status === SubscriptionStatus.ACTIVE) {
      await tx.userRole.upsert({
        where: {
          userId_roleId: {
            userId,
            roleId: roleToAssignId,
          },
        },
        update: {},
        create: {
          userId,
          roleId: roleToAssignId,
        },
      });

      logger.info('subscription.role.assigned', {
        userId,
        roleId: roleToAssignId,
        reason: 'webhook_new_subscription',
      });
    }

    logger.info('subscription.created.fromWebhook', {
      subscriptionId: subscription.id,
      userId,
      originalTransactionId,
    });

    return subscription;
  });
}

async function updateSubscriptionStatus(
  originalTransactionId: string,
  status: SubscriptionStatus,
  expiresAt: Date,
) {
  // Önce mevcut aboneliği bul
  const subscription = await prisma.userSubscription.findUnique({
    where: { originalTransactionId },
    include: {
      subscriptionPlan: true,
    },
  });

  // Eğer abonelik yoksa, Purchase'tan userId'yi bul ve yeni abonelik oluştur
  if (!subscription) {
    // Purchase'tan userId'yi bul
    const purchase = await prisma.purchase.findFirst({
      where: {
        originalTransactionId: originalTransactionId,
        type: 'ITEM', // Subscription bir ITEM olarak satın alınmış olabilir
      },
      include: {
        caravanItem: {
          include: {
            storeProduct: {
              include: {
                subscriptionPlans: true,
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    if (!purchase || !purchase.caravanItem?.storeProduct) {
      logger.warn('subscription.update.noPurchase', { originalTransactionId });
      return null;
    }

    const storeProduct = purchase.caravanItem.storeProduct;
    if (storeProduct.subscriptionPlans.length === 0) {
      logger.warn('subscription.update.noPlan', { storeProductId: storeProduct.id });
      return null;
    }

    const subscriptionPlan = storeProduct.subscriptionPlans[0];
    const userId = purchase.userId;

    // Yeni abonelik oluştur
    return await prisma.$transaction(async tx => {
      const newSubscription = await tx.userSubscription.create({
        data: {
          userId,
          subscriptionPlanId: subscriptionPlan.id,
          storeProductId: storeProduct.id,
          originalTransactionId,
          latestTransactionId: originalTransactionId,
          platform: purchase.provider,
          status,
          startsAt: new Date(),
          expiresAt,
          isAutoRenewing: true,
        },
        include: {
          subscriptionPlan: true,
        },
      });

      logger.info('subscription.created.fromWebhook', {
        subscriptionId: newSubscription.id,
        userId,
        originalTransactionId,
      });

      return newSubscription;
    });
  }

  // Aboneliği güncelle ve rol yönetimini yap
  const roleToAssignId = subscription.subscriptionPlan.roleToAssignId;
  const userId = subscription.userId;

  await prisma.$transaction(async tx => {
    // Status güncelle
    await tx.userSubscription.update({
      where: { id: subscription.id },
      data: {
        status,
        expiresAt,
        isAutoRenewing: subscription.isAutoRenewing,
      },
    });

    // Rol yönetimi
    if (roleToAssignId) {
      if (status === SubscriptionStatus.ACTIVE) {
        // Aktif abonelik - rolü ata
        await tx.userRole.upsert({
          where: {
            userId_roleId: {
              userId,
              roleId: roleToAssignId,
            },
          },
          update: {},
          create: {
            userId,
            roleId: roleToAssignId,
          },
        });

        logger.info('subscription.role.assigned', {
          userId,
          roleId: roleToAssignId,
          reason: 'webhook_active',
        });
      } else if (status === SubscriptionStatus.EXPIRED || status === SubscriptionStatus.CANCELED) {
        // Expired veya Canceled - rolü kaldır
        await tx.userRole.deleteMany({
          where: {
            userId,
            roleId: roleToAssignId,
          },
        });

        logger.info('subscription.role.removed', {
          userId,
          roleId: roleToAssignId,
          reason: `webhook_${status.toLowerCase()}`,
        });
      }
      // PAST_DUE durumunda rol kalır (grace period)
    }
  });
}

async function updateAutoRenewStatus(originalTransactionId: string, isAutoRenewing: boolean) {
  await prisma.userSubscription.updateMany({
    where: { originalTransactionId },
    data: { isAutoRenewing },
  });
}

// ---------- USER SUBSCRIPTION QUERIES ----------

/**
 * Kullanıcının aktif aboneliğini getirir.
 * Aktif abonelik: status = ACTIVE ve (expiresAt null veya expiresAt > now)
 */
export async function getUserActiveSubscription(userId: string) {
  try {
    const now = new Date();
    const subscription = await prisma.userSubscription.findFirst({
      where: {
        userId,
        status: SubscriptionStatus.ACTIVE,
        OR: [
          { expiresAt: null }, // Lifetime subscription
          { expiresAt: { gt: now } }, // Not expired yet
        ],
      },
      include: {
        subscriptionPlan: {
          include: {
            roleToAssign: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc', // En yeni aboneliği getir
      },
    });

    return subscription;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UserSubscription');
  }
}

/**
 * Kullanıcının aktif aboneliği var mı kontrol eder.
 */
export async function hasActiveSubscription(userId: string): Promise<boolean> {
  const subscription = await getUserActiveSubscription(userId);
  return subscription !== null;
}

/**
 * Kullanıcının tüm aboneliklerini getirir.
 */
export async function getUserSubscriptions(userId: string) {
  try {
    const subscriptions = await prisma.userSubscription.findMany({
      where: { userId },
      include: {
        subscriptionPlan: {
          include: {
            roleToAssign: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    return subscriptions;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UserSubscription');
  }
}
