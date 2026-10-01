import { randomUUID } from 'crypto';
import prisma from '../../../core/config/db';
import { removeSubscriptionRoleSafely } from '../subscription-role.guard';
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

      // BUG-AVI 1 (2026-08-09) — H3'ün ADMIN-YOLU İKİZİ kapatıldı:
      // storeProductId HAM yazılıyordu (Apple ürün dizesi → P2003 → 500;
      // yanlış UUID → sessiz plan/ürün çapraz bağlanması). Çözümleme,
      // subscription-purchase ile aynı: önce id, sonra apple/google ürün
      // kimliği; yazılan HER ZAMAN kaydın UUID'si. Ürün, seçilen planın
      // bağlı olduğu ürünle de tutarlı olmalı.
      let resolvedStoreProductId: string | undefined;
      if (cmd.storeProductId) {
        const product =
          (await tx.storeProduct.findUnique({ where: { id: cmd.storeProductId } })) ??
          (await tx.storeProduct.findFirst({
            where: {
              OR: [
                { appleProductId: cmd.storeProductId },
                { googleProductId: cmd.storeProductId },
              ],
            },
          }));
        if (!product) {
          throw new HttpError(404, 'Store product not found', {
            storeProductId: cmd.storeProductId,
          });
        }
        if (plan.storeProductId && plan.storeProductId !== product.id) {
          throw new HttpError(
            400,
            'Store product does not belong to the selected subscription plan',
          );
        }
        resolvedStoreProductId = product.id;
      }

      // originalTransactionId İSTEMCİDEN ALINMAZ: kolon @unique ve hem
      // webhook'lar hem purchaseSubscription satırı bu anahtarla bulur —
      // gerçek bir Apple otx girilirse GERÇEK ödeyen kullanıcı 409
      // SUBSCRIPTION_OWNED_BY_OTHER_ACCOUNT yer (para alınmış hâlde) ve
      // webhook güncellemeleri yanlış satıra akar. Manuel kayıt DAİMA
      // 'manual-' uzayında yaşar (uuid — Date.now() aynı ms'de P2002'ydi);
      // verilen değer varsa da öneke zorlanır.
      const manualOtx = cmd.originalTransactionId
        ? (cmd.originalTransactionId.startsWith('manual-')
            ? cmd.originalTransactionId
            : `manual-${cmd.originalTransactionId}`)
        : `manual-${randomUUID()}`;

      // Abonelik oluştur
      const subscription = await tx.userSubscription.create({
        data: {
          userId: cmd.userId,
          subscriptionPlanId: cmd.subscriptionPlanId,
          storeProductId: resolvedStoreProductId,
          originalTransactionId: manualOtx,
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

      // FIX (audit): admin manuel abonelik rol ATAMIYORDU (webhook yolu atıyor). ACTIVE +
      // roleToAssignId ise rolü ata (subscription.service role-lifecycle'ı ile aynı). NOT:
      // tier-grant (P1X/item ödülü) bilinçli olarak verilmez — comp/manuel abonelik için
      // ödül dağıtımı ürün kararı + idempotency gerektirir (webhook/monthly-grant job birincil yol).
      if (plan.roleToAssignId && subscription.status === SubscriptionStatus.ACTIVE) {
        // yoksa doğar, yarışsız (ON CONFLICT DO NOTHING): boş update'li upsert SELECT + INSERT koşar, eşzamanlı ilk yazımda P2002 atardı.
        await tx.userRole.createMany({ data: { userId: cmd.userId, roleId: plan.roleToAssignId }, skipDuplicates: true });
        logger.info('userSubscription.role.assigned', {
          userId: cmd.userId,
          roleId: plan.roleToAssignId,
          reason: 'admin_create',
        });
      }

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

    const subscription = await prisma.$transaction(async tx => {
      const updated = await tx.userSubscription.update({
        where: { id: cmd.id },
        data: {
          status: cmd.status,
          expiresAt: cmd.expiresAt,
          isAutoRenewing: cmd.isAutoRenewing,
          cancelledAt: cmd.cancelledAt,
        },
        include: {
          subscriptionPlan: true,
        },
      });

      // FIX (audit): status değişiminde rol YÖNETİLMİYORDU. Webhook lifecycle'ı ile aynı:
      // ACTIVE → rolü ata, EXPIRED/CANCELED → kaldır. (status verilmediyse dokunma.)
      const roleId = updated.subscriptionPlan?.roleToAssignId;
      if (roleId && cmd.status) {
        if (cmd.status === SubscriptionStatus.ACTIVE) {
          // yoksa doğar, yarışsız (ON CONFLICT DO NOTHING): boş update'li upsert SELECT + INSERT koşar, eşzamanlı ilk yazımda P2002 atardı.
          await tx.userRole.createMany({ data: { userId: updated.userId, roleId }, skipDuplicates: true });
        } else if (
          cmd.status === SubscriptionStatus.EXPIRED ||
          cmd.status === SubscriptionStatus.CANCELED
        ) {
          // §6-10 — güvenli söküm: temel USER rolü sökülmez, başka canlı
          // abonelik aynı rolü veriyorsa da sökülmez.
          await removeSubscriptionRoleSafely(tx, updated.userId, roleId, {
            excludeSubscriptionId: updated.id,
            reason: `admin_update_${cmd.status.toLowerCase()}`,
          });
        }
      }

      return updated;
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

      // FIX (audit) + §6-10 revizyonu: iptalde rol sökümü artık GÜVENLİ —
      // temel USER rolü (kayıtta verilir, aboneliğin malı değildir) sökülmez;
      // başka canlı abonelik aynı rolü veriyorsa da sökülmez.
      if (sub.subscriptionPlan?.roleToAssignId) {
        await removeSubscriptionRoleSafely(tx, sub.userId, sub.subscriptionPlan.roleToAssignId, {
          excludeSubscriptionId: sub.id,
          reason: 'admin_cancel',
        });
      }

      logger.info('userSubscription.cancel.success', { subscriptionId });
      return updated;
    });

    return subscription;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UserSubscription');
  }
};

