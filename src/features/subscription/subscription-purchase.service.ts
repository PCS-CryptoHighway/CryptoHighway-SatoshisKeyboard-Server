import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import logger from '../../core/config/logger';
import storeProviderService from '../store-provider';
import { PaymentProvider, SubscriptionGrantReason, SubscriptionStatus } from '@prisma/client';
import { getSecureContext } from '../../core/config/context';
import { ensurePermission } from '../../core/services/permission.service';
import { grantTierRewards, TierLevel } from './grant/subscription-grant.service';

/**
 * Kullanıcı abonelik satın alır (İlk satın alma)
 * Bu endpoint frontend'den çağrılır, satın alma doğrulanır ve UserSubscription oluşturulur
 * Sonrasında webhook'lar aboneliği yönetir (yenileme, iptal, vs.)
 */
export const purchaseSubscription = async (data: {
  storeProductId: string;
  receipt: string;
  provider: PaymentProvider;
}) => {
  try {
    ensurePermission('subscription/PURCHASE', { allowRoles: ['USER'] });
    const ctx = getSecureContext();
    if (!ctx) {
      throw new HttpError(401, 'Unauthorized');
    }

    const userId = ctx.userId;
    const { storeProductId, receipt, provider } = data;

    logger.debug('subscription.purchase.start', { userId, storeProductId, provider });

    // StoreProduct'ı kontrol et (ID veya Apple/Google product ID ile arama)
    let storeProduct = await prisma.storeProduct.findUnique({
      where: { id: storeProductId },
      include: {
        subscriptionPlans: true,
      },
    });

    // UUID ile bulunamadıysa Apple/Google product ID ile dene
    if (!storeProduct) {
      storeProduct = await prisma.storeProduct.findFirst({
        where: {
          OR: [
            { appleProductId: storeProductId },
            { googleProductId: storeProductId },
          ],
        },
        include: {
          subscriptionPlans: true,
        },
      });
    }

    if (!storeProduct) {
      throw new HttpError(404, 'Store product not found');
    }

    if (storeProduct.subscriptionPlans.length === 0) {
      throw new HttpError(400, 'Store product has no subscription plan');
    }

    const subscriptionPlan = storeProduct.subscriptionPlans[0];
    const providerProductId =
      provider === PaymentProvider.APPLE
        ? storeProduct.appleProductId
        : storeProduct.googleProductId;

    // Satın alma doğrulama
    const validationResult = await storeProviderService.validate({
      provider,
      token: receipt,
      productId: providerProductId,
    });

    if (!validationResult.success || !validationResult.isValid) {
      throw new HttpError(
        400,
        'Subscription purchase validation failed',
        {
          provider,
          validationError: validationResult.error,
          transactionId: validationResult.transactionId,
        },
        'SUBSCRIPTION_PURCHASE_VALIDATION_ERROR',
      );
    }

    // Integrity: imzalı transaction'ın gerçek productId'si, iddia edilen tier ile
    // eşleşmeli — yoksa ucuz bir makbuzla pahalı abonelik tier'ı talep edilebilir.
    if (validationResult.productId && validationResult.productId !== providerProductId) {
      logger.error('subscription.integrity.productMismatch', {
        expected: providerProductId,
        received: validationResult.productId,
        transactionId: validationResult.transactionId,
      });
      throw new HttpError(
        400,
        'Subscription purchase validation failed',
        { provider, transactionId: validationResult.transactionId },
        'SUBSCRIPTION_PURCHASE_VALIDATION_ERROR',
      );
    }

    const originalTransactionId =
      validationResult.originalTransactionId || validationResult.transactionId;

    // Abonelik detaylarını al (expiry date için)
    let expiresAt: Date | null = null;
    if (subscriptionPlan.duration === 'MONTHLY') {
      expiresAt = new Date();
      expiresAt.setMonth(expiresAt.getMonth() + 1);
    }

    // UserSubscription oluştur
    const subscription = await prisma.$transaction(async tx => {
      // Mevcut abonelik var mı kontrol et
      const existing = await tx.userSubscription.findUnique({
        where: { originalTransactionId },
      });

      if (existing) {
        logger.warn('subscription.purchase.alreadyExists', { originalTransactionId, userId });
        throw new HttpError(409, 'Subscription already exists');
      }

      // Yeni abonelik oluştur
      const newSubscription = await tx.userSubscription.create({
        data: {
          userId,
          subscriptionPlanId: subscriptionPlan.id,
          storeProductId,
          originalTransactionId,
          latestTransactionId: validationResult.transactionId,
          platform: provider,
          status: SubscriptionStatus.ACTIVE,
          startsAt: new Date(),
          expiresAt,
          isAutoRenewing: true,
        },
        include: {
          subscriptionPlan: true,
        },
      });

      // Kullanıcıya abonelik rolünü ata
      const roleToAssignId = subscriptionPlan.roleToAssignId;
      if (roleToAssignId) {
        await tx.userRole.upsert({
          where: {
            userId_roleId: {
              userId,
              roleId: roleToAssignId,
            },
          },
          update: {}, // Zaten varsa güncelleme yapma
          create: {
            userId,
            roleId: roleToAssignId,
          },
        });

        logger.info('subscription.role.assigned', {
          userId,
          roleId: roleToAssignId,
          subscriptionId: newSubscription.id,
        });
      }

      logger.info('subscription.purchase.success', {
        subscriptionId: newSubscription.id,
        userId,
        originalTransactionId,
      });

      // Tier grant — first-purchase content (plan §10.5).
      // İçerik `TIER_GRANTS[tierLevel].firstGrant` config'inden gelir.
      // Idempotency: (subscriptionId, FIRST_PURCHASE, monthIndex=0) unique.
      const tierLevel = subscriptionPlan.tierLevel as TierLevel;
      if (tierLevel >= 1 && tierLevel <= 4) {
        await grantTierRewards(
          userId,
          tierLevel,
          {
            reason: SubscriptionGrantReason.FIRST_PURCHASE,
            subscriptionId: newSubscription.id,
            monthIndex: 0,
          },
          tx,
        );
      } else {
        logger.warn('subscription.purchase.unknownTierLevel', {
          subscriptionId: newSubscription.id,
          tierLevel,
        });
      }

      return newSubscription;
    });

    return subscription;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'SubscriptionPurchase');
  }
};
