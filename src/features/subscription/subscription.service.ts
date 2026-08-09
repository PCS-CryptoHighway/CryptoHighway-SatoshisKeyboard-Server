import { SubscriptionStatus, PaymentProvider, SubscriptionGrantReason } from '@prisma/client';
import { AutoRenewStatus, NotificationTypeV2 } from '@apple/app-store-server-library';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import prisma from '../../core/config/db';
import storeProviderService from '../store-provider';
import {
  verifyAndDecodeNotification,
  verifyAndDecodeTransaction,
  verifyAndDecodeRenewalInfo,
  VerificationException,
} from '../store-provider/apple.jws-verifier';
import logger from '../../core/config/logger';
import { grantTierRewards, TierLevel } from './grant/subscription-grant.service';
import { processAppleRefund } from '../refund/refund.service';

/**
 * monthIndex = startsAt'tan bu yana tam takvim ayı sayısı.
 * DID_RENEW için deterministic → Apple webhook replay edilirse aynı değer döner,
 * SubscriptionGrantLog(subscriptionId, MONTHLY_RENEWAL, monthIndex) idempotency hit.
 */
function computeMonthIndex(startsAt: Date, now: Date): number {
  const months =
    (now.getFullYear() - startsAt.getFullYear()) * 12 + (now.getMonth() - startsAt.getMonth());
  return Math.max(1, months);
}

/**
 * DID_RENEW / SUBSCRIBED sonrası monthly tier grant'ı uygular. Idempotent.
 */
async function applyMonthlyGrantForOriginalTx(originalTransactionId: string, at: Date = new Date()) {
  const sub = await prisma.userSubscription.findUnique({
    where: { originalTransactionId },
    include: { subscriptionPlan: true },
  });
  if (!sub || !sub.subscriptionPlan) {
    logger.warn('[apple-webhook] monthly grant skipped — subscription not found', {
      originalTransactionId,
    });
    return;
  }
  const tierLevel = sub.subscriptionPlan.tierLevel;
  if (tierLevel < 1 || tierLevel > 4) {
    logger.warn('[apple-webhook] monthly grant skipped — unknown tier', {
      originalTransactionId,
      tierLevel,
    });
    return;
  }
  const monthIndex = computeMonthIndex(sub.startsAt, at);
  await prisma.$transaction(async tx => {
    await grantTierRewards(
      sub.userId,
      tierLevel as TierLevel,
      {
        reason: SubscriptionGrantReason.MONTHLY_RENEWAL,
        subscriptionId: sub.id,
        monthIndex,
      },
      tx,
    );
  });
}

// ---------- APPLE WEBHOOK ----------

export const processAppleWebhook = async (body: { signedPayload: string }) => {
  try {
    // Notification payload — Apple Root CA chain + ES256 imza doğrulaması ile decode.
    const decodedPayload = await verifyAndDecodeNotification(body.signedPayload);

    const signedTransactionInfo = decodedPayload.data?.signedTransactionInfo;
    if (!signedTransactionInfo) {
      logger.warn('[apple-webhook] data.signedTransactionInfo yok', {
        notificationType: decodedPayload.notificationType,
      });
      return { success: false, reason: 'missing_signedTransactionInfo' };
    }

    const transactionInfo = await verifyAndDecodeTransaction(signedTransactionInfo);

    const originalTransactionId = transactionInfo.originalTransactionId;
    if (!originalTransactionId) {
      logger.warn('[apple-webhook] transactionInfo.originalTransactionId yok');
      return { success: false, reason: 'missing_originalTransactionId' };
    }

    const newExpiresAt = transactionInfo.expiresDate
      ? new Date(Number(transactionInfo.expiresDate))
      : new Date();

    switch (decodedPayload.notificationType) {
      // ---- Aktif / yenilenen abonelik ----
      case NotificationTypeV2.DID_RENEW:
      case NotificationTypeV2.SUBSCRIBED:
      case NotificationTypeV2.RENEWAL_EXTENDED:
        await updateSubscriptionStatus(
          originalTransactionId,
          SubscriptionStatus.ACTIVE,
          newExpiresAt,
        );
        // DID_RENEW → tier monthly grant (MONTHLY_RENEWAL). İdempotent.
        // SUBSCRIBED / RENEWAL_EXTENDED de aynı yolu kullanır; FIRST_PURCHASE
        // ilk satın alımda purchaseSubscription tarafından çağrıldı, burası monthly tick.
        if (decodedPayload.notificationType === NotificationTypeV2.DID_RENEW) {
          await applyMonthlyGrantForOriginalTx(originalTransactionId, newExpiresAt);
        }
        break;

      // ---- Auto-renew toggle ----
      case NotificationTypeV2.DID_CHANGE_RENEWAL_STATUS:
      case NotificationTypeV2.DID_CHANGE_RENEWAL_PREF: {
        const signedRenewalInfo = decodedPayload.data?.signedRenewalInfo;
        if (!signedRenewalInfo) {
          logger.warn('[apple-webhook] renewal info yok', {
            notificationType: decodedPayload.notificationType,
          });
          break;
        }
        const renewalInfo = await verifyAndDecodeRenewalInfo(signedRenewalInfo);
        const isAutoRenewOn = renewalInfo.autoRenewStatus === AutoRenewStatus.ON;
        await updateAutoRenewStatus(originalTransactionId, isAutoRenewOn);
        break;
      }

      // ---- Pasif duruma geçiş ----
      case NotificationTypeV2.EXPIRED:
      case NotificationTypeV2.DID_FAIL_TO_RENEW:
      case NotificationTypeV2.GRACE_PERIOD_EXPIRED:
        await updateSubscriptionStatus(
          originalTransactionId,
          SubscriptionStatus.EXPIRED,
          newExpiresAt,
        );
        break;

      // ---- İptal / iade ----
      case NotificationTypeV2.REVOKE:
      case NotificationTypeV2.REFUND:
        await updateSubscriptionStatus(
          originalTransactionId,
          SubscriptionStatus.CANCELED,
          new Date(),
        );
        // BUG-AVI 1 (2026-08-09) — CONSUMABLE İADE KÖPRÜSÜ: bu bildirim bir
        // TOPUP/ITEM/PACK iadesiyse yukarıdaki satır no-op'tu (abonelik
        // satırı yok) ve para iade edilip Gold/item CEPTE kalıyordu; grace/
        // suspend iade-borcu makinesi hiç ateşlenmiyordu. Google RTDN ile
        // aynı boğaz (processRefund) — Purchase yoksa köprü sessiz null
        // (bildirim aboneliğe aittir, üst satır işledi). Hata non-fatal:
        // webhook 200 dönmeli ki Apple sağlıklı retry etsin.
        try {
          await processAppleRefund(originalTransactionId, transactionInfo.transactionId);
        } catch (error) {
          logger.error('[apple-webhook] consumable refund bridge failed', {
            originalTransactionId,
            error: String((error as Error)?.message ?? error),
          });
        }
        break;

      // ---- İade geri alındı → abonelik yeniden aktif ----
      case NotificationTypeV2.REFUND_REVERSED:
        await updateSubscriptionStatus(
          originalTransactionId,
          SubscriptionStatus.ACTIVE,
          newExpiresAt,
        );
        logger.info('[apple-webhook] refund reversed — subscription reactivated', {
          originalTransactionId,
        });
        break;

      // ---- State değişikliği yok, log yeterli ----
      case NotificationTypeV2.REFUND_DECLINED:
      case NotificationTypeV2.PRICE_INCREASE:
      case NotificationTypeV2.OFFER_REDEEMED:
      case NotificationTypeV2.ONE_TIME_CHARGE:
      case NotificationTypeV2.CONSUMPTION_REQUEST:
      case NotificationTypeV2.EXTERNAL_PURCHASE_TOKEN:
      case NotificationTypeV2.TEST:
        logger.info('[apple-webhook] notification received (no state change)', {
          notificationType: decodedPayload.notificationType,
          subtype: decodedPayload.subtype,
          originalTransactionId,
        });
        break;

      default:
        logger.warn('[apple-webhook] unknown notificationType', {
          notificationType: decodedPayload.notificationType,
          subtype: decodedPayload.subtype,
        });
        break;
    }

    return { success: true };
  } catch (error) {
    if (error instanceof VerificationException) {
      // Signed payload Apple'ın beklediği cert chain / imzaya uymuyor.
      // State değişikliği yok, controller tarafı Apple'a 200 döner (retry olmasın, log yeterli).
      logger.error('[apple-webhook] signedPayload doğrulaması başarısız', {
        status: error.status,
        message: error.message,
      });
      return { success: false, reason: 'verification_failed', status: error.status };
    }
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
