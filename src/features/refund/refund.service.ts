import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import { PaymentProvider, PurchaseStatus, PurchaseType, RefundReason } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { ensurePermission } from '../../core/services/permission.service';
import { forceWithDrawFunds } from '../memoryCore/memoryCore.service';

export interface ProcessRefundCommand {
  purchaseId: string;
  reason: RefundReason;
  googleOrderId?: string;
  notificationType?: number;
}

export interface RefundResult {
  refundId: string;
  purchaseId: string;
  userId: string;
  type: PurchaseType;
  resultedInSuspension: boolean;
  balanceAfterRefund?: string;
  quantityAfterRefund?: number;
}

/**
 * 7-gün grace periyotlu refund sistemi.
 *
 * Akış:
 * 1. Bakiye/item kontrolü YAPMA — direkt decrement et (Apple/Google kuralı).
 * 2. Decrement sonucu negatif ise: Refund kaydında `resultedInSuspension=true` işaretle,
 *    log kaydı düşür. Kullanıcı HEMEN suspend edilmez — 7 gün grace tanınır.
 * 3. Grace süresi bitmiş ve hâlâ negatifse `scanExpiredGracePeriodsAndSuspend`
 *    (scheduler günde bir kez çağırır) o zaman suspend eder.
 *
 * Why: Tek bir refund anında hesabı kilitlemek legit kullanıcıya ölçüsüz zarar verir.
 * Grace süresi, kullanıcının durumu fark edip top-up yapması veya oyun içinde kazanç
 * yoluyla bakiyeyi toparlaması için alan verir.
 */
export const REFUND_GRACE_PERIOD_DAYS = 7;
const REFUND_GRACE_PERIOD_MS = REFUND_GRACE_PERIOD_DAYS * 24 * 60 * 60 * 1000;

export const processRefund = async (cmd: ProcessRefundCommand): Promise<RefundResult> => {
  try {
    ensurePermission('refund/PROCESS', { allowRoles: ['ADMIN', 'SERVICE'] });

    logger.info('refund.process.start', { purchaseId: cmd.purchaseId, reason: cmd.reason });

    // 1. Purchase'ı bul
    const purchase = await prisma.purchase.findUnique({
      where: { id: cmd.purchaseId },
      include: {
        topup: true,
        caravanItem: {
          include: { item: true },
        },
        refund: true,
      },
    });

    if (!purchase) {
      throw new HttpError(404, 'Purchase not found', { purchaseId: cmd.purchaseId });
    }

    // Zaten refund edilmiş mi?
    if (purchase.refund) {
      throw new HttpError(409, 'Purchase already refunded', {
        purchaseId: cmd.purchaseId,
        refundId: purchase.refund.id,
      });
    }

    if (purchase.status === PurchaseStatus.REFUNDED) {
      throw new HttpError(409, 'Purchase already marked as refunded');
    }

    // 2. Transaction içinde Zero Tolerance refund işlemi
    const result = await prisma.$transaction(async tx => {
      let resultedInSuspension = false;
      let balanceAfterRefund: Decimal | undefined;
      let quantityAfterRefund: number | undefined;
      let refundAmount: Decimal | undefined;
      let refundCurrency: string | undefined;
      let refundItemId: string | undefined;

      if (purchase.type === PurchaseType.TOPUP && purchase.topup) {
        // TOPUP Refund: GOLD topup'lar UserItem (GOLD item) quantity'sine grant
        // edilir (memoryCore değil); bu yüzden currency'ye göre DOĞRU yerden düş.
        // Eskiden tüm topup'lar memoryCore'dan düşülüyordu → GOLD refund'unda
        // kullanıcı GOLD'u koruyup memoryCore yanlış eksiliyordu.
        const { amount, currency } = purchase.topup;
        refundAmount = amount;
        refundCurrency = currency;

        if (currency === 'GOLD') {
          const goldItem = await tx.item.findUnique({
            where: { itemCode: 'GOLD' },
            select: { id: true },
          });
          if (!goldItem) {
            throw new HttpError(500, 'GOLD item not found in database');
          }
          refundItemId = goldItem.id;
          const decBy = amount.toNumber();
          const goldUserItem = await tx.userItem.findUnique({
            where: {
              user_item_unique_user_item: {
                userId: purchase.userId,
                itemId: goldItem.id,
                level: 0,
              },
            },
          });
          const newGoldQty = (goldUserItem?.quantity ?? 0) - decBy;
          quantityAfterRefund = newGoldQty;
          if (goldUserItem) {
            await tx.userItem.update({
              where: { id: goldUserItem.id },
              data: { quantity: newGoldQty },
            });
          } else {
            await tx.userItem.create({
              data: {
                userId: purchase.userId,
                itemId: goldItem.id,
                level: 0,
                quantity: newGoldQty,
              },
            });
          }
          logger.info('refund.topup.gold.decremented', {
            userId: purchase.userId,
            amount: decBy,
            newQuantity: newGoldQty,
          });
          if (newGoldQty < 0) {
            resultedInSuspension = true;
            const graceEndsAt = new Date(Date.now() + REFUND_GRACE_PERIOD_MS);
            logger.info('refund.gold.negative.graceStarted', {
              userId: purchase.userId,
              quantity: newGoldQty,
              graceEndsAt: graceEndsAt.toISOString(),
            });
          }
        } else {
          const memoryCore = await tx.memoryCore.findUnique({
            where: { userId: purchase.userId },
            include: { poolBalances: true },
          });

          if (!memoryCore) {
            throw new HttpError(404, 'User memoryCore not found');
          }

          const currentBalance = memoryCore.poolBalances.reduce(
            (sum, pb) => sum.plus(pb.p1xBalance),
            new Decimal(0),
          );
          const newBalance = currentBalance.minus(amount);

          balanceAfterRefund = newBalance;

          await forceWithDrawFunds(
            tx,
            {
              userId: purchase.userId,
              amount,
              source: 'BALANCE',
              pool: 'MAIN',
            },
            {
              type: 'ADJUSTMENT',
              referenceId: purchase.id,
              referenceType: 'PURCHASE',
              description: `Refund TOPUP (${cmd.reason})`,
              meta: { reason: cmd.reason, provider: purchase.provider },
            },
          );

          logger.info('refund.topup.decremented', {
            userId: purchase.userId,
            currency,
            amount: amount.toString(),
            previousBalance: currentBalance.toString(),
            newBalance: newBalance.toString(),
          });

          // Negatif bakiye → grace dönemi başlar (hemen suspend edilmez)
          if (newBalance.lt(0)) {
            resultedInSuspension = true; // "this refund put user into grace" flag'i
            const graceEndsAt = new Date(Date.now() + REFUND_GRACE_PERIOD_MS);
            logger.info('refund.balance.negative.graceStarted', {
              userId: purchase.userId,
              balance: newBalance.toString(),
              graceEndsAt: graceEndsAt.toISOString(),
            });
          }
        }
      } else if (purchase.type === PurchaseType.ITEM && purchase.caravanItem) {
        // ITEM Refund: Decrement UserItem quantity
        refundItemId = purchase.caravanItem.itemId;

        const userItem = await tx.userItem.findUnique({
          where: {
            user_item_unique_user_item: {
              userId: purchase.userId,
              itemId: refundItemId,
              level: 0, // Refunded items from Caravan are always level 0
            },
          },
        });

        let newQuantity: number;

        if (userItem) {
          // Var olan item'dan düş
          newQuantity = userItem.quantity - 1;
          quantityAfterRefund = newQuantity;

          await tx.userItem.update({
            where: { id: userItem.id },
            data: { quantity: newQuantity },
          });

          logger.info('refund.item.decremented', {
            userId: purchase.userId,
            itemId: refundItemId,
            previousQuantity: userItem.quantity,
            newQuantity,
          });
        } else {
          // UserItem hiç yok → -1 olarak oluştur
          newQuantity = -1;
          quantityAfterRefund = newQuantity;

          await tx.userItem.create({
            data: {
              userId: purchase.userId,
              itemId: refundItemId,
              quantity: newQuantity,
            },
          });

          logger.info('refund.item.created_negative', {
            userId: purchase.userId,
            itemId: refundItemId,
            quantity: newQuantity,
          });
        }

        // Negatif quantity → grace dönemi başlar (hemen suspend edilmez)
        if (newQuantity < 0) {
          resultedInSuspension = true; // "this refund put user into grace" flag'i
          const graceEndsAt = new Date(Date.now() + REFUND_GRACE_PERIOD_MS);
          logger.info('refund.itemQuantity.negative.graceStarted', {
            userId: purchase.userId,
            itemId: refundItemId,
            quantity: newQuantity,
            graceEndsAt: graceEndsAt.toISOString(),
          });
        }
      }

      // 3. Refund kaydı oluştur
      const refund = await tx.refund.create({
        data: {
          purchaseId: purchase.id,
          userId: purchase.userId,
          type: purchase.type,
          reason: cmd.reason,
          amount: refundAmount,
          currency: refundCurrency,
          itemId: refundItemId,
          itemQuantity: 1,
          resultedInSuspension,
          balanceAfterRefund,
          quantityAfterRefund,
          googleOrderId: cmd.googleOrderId,
          notificationType: cmd.notificationType,
        },
      });

      // 4. Purchase status'ü güncelle
      await tx.purchase.update({
        where: { id: purchase.id },
        data: { status: PurchaseStatus.REFUNDED },
      });

      return {
        refundId: refund.id,
        purchaseId: purchase.id,
        userId: purchase.userId,
        type: purchase.type,
        resultedInSuspension,
        balanceAfterRefund: balanceAfterRefund?.toString(),
        quantityAfterRefund,
      };
    });

    logger.info('refund.process.success', result);

    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Refund');
  }
};

/**
 * Google Play RTDN'den gelen purchaseToken ile refund işlemi
 */
export const processGoogleRefund = async (
  purchaseToken: string,
  productId: string,
  orderId: string,
  notificationType: number,
): Promise<RefundResult | null> => {
  try {
    logger.info('refund.google.start', { purchaseToken, productId, orderId, notificationType });

    // Purchase'ı transactionId veya originalTransactionId ile bul
    const purchase = await prisma.purchase.findFirst({
      where: {
        provider: PaymentProvider.GOOGLE,
        OR: [
          { transactionId: purchaseToken },
          { originalTransactionId: purchaseToken },
          { transactionId: orderId },
        ],
      },
    });

    if (!purchase) {
      logger.warn('refund.google.purchase_not_found', { purchaseToken, orderId });
      return null;
    }

    return processRefund({
      purchaseId: purchase.id,
      reason: RefundReason.GOOGLE_VOIDED,
      googleOrderId: orderId,
      notificationType,
    });
  } catch (error) {
    logger.error('refund.google.error', { error, purchaseToken, orderId });
    throw error;
  }
};

/**
 * Refund kayıtlarını listele (Admin)
 */
export const listRefunds = async (opts: { take?: number; cursor?: string }) => {
  try {
    ensurePermission('refund/QUERY', { allowRoles: ['ADMIN'] });

    const refunds = await prisma.refund.findMany({
      take: opts.take ?? 50,
      ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: { id: true, username: true, email: true, isSuspended: true },
        },
        purchase: {
          select: { id: true, type: true, provider: true, transactionId: true },
        },
      },
    });

    return refunds;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Refund');
  }
};

/**
 * Tek refund kaydı getir
 */
export const getRefund = async (id: string) => {
  try {
    ensurePermission('refund/READ', { allowRoles: ['ADMIN'] });

    const refund = await prisma.refund.findUnique({
      where: { id },
      include: {
        user: {
          select: { id: true, username: true, email: true, isSuspended: true, suspendedAt: true },
        },
        purchase: true,
      },
    });

    if (!refund) {
      throw new HttpError(404, 'Refund not found');
    }

    return refund;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Refund');
  }
};

// ---- Grace period scan ----

/**
 * Refund sonrası kullanıcının hâlâ negatif durumda olup olmadığını döndürür.
 * - TOPUP refund: memoryCore toplam p1xBalance < 0 mı?
 * - ITEM refund: ilgili item quantity < 0 olan userItem var mı?
 */
async function isUserStillNegative(
  userId: string,
  refund: { type: PurchaseType; itemId: string | null },
): Promise<boolean> {
  if (refund.type === PurchaseType.TOPUP) {
    const memoryCore = await prisma.memoryCore.findUnique({
      where: { userId },
      include: { poolBalances: true },
    });
    if (!memoryCore) return false;
    const total = memoryCore.poolBalances.reduce(
      (sum, pb) => sum.plus(pb.p1xBalance),
      new Decimal(0),
    );
    return total.lt(0);
  }
  if (refund.type === PurchaseType.ITEM && refund.itemId) {
    const negativeItem = await prisma.userItem.findFirst({
      where: { userId, itemId: refund.itemId, quantity: { lt: 0 } },
    });
    return negativeItem != null;
  }
  return false;
}

/**
 * Grace süresi dolmuş ve hâlâ negatif durumda olan kullanıcıları tarar,
 * durumları düzeltilmemişse suspend eder.
 *
 * Scheduler tarafından günde bir çağrılır (refund.grace.scan cron).
 * Returns: ele alınan refund sayısı + sonuç kırılımı.
 */
export const scanExpiredGracePeriodsAndSuspend = async (): Promise<{
  scanned: number;
  suspended: number;
  recovered: number;
}> => {
  const cutoff = new Date(Date.now() - REFUND_GRACE_PERIOD_MS);

  const expiredRefunds = await prisma.refund.findMany({
    where: {
      resultedInSuspension: true,
      createdAt: { lt: cutoff },
    },
    include: {
      user: { select: { id: true, isSuspended: true } },
    },
  });

  let suspended = 0;
  let recovered = 0;

  for (const refund of expiredRefunds) {
    if (refund.user.isSuspended) {
      continue; // Başka bir yolla zaten suspend olmuş, atla
    }

    const stillNegative = await isUserStillNegative(refund.userId, {
      type: refund.type,
      itemId: refund.itemId,
    });

    if (stillNegative) {
      await prisma.user.update({
        where: { id: refund.userId },
        data: {
          isSuspended: true,
          suspendedAt: new Date(),
        },
      });
      logger.warn('refund.grace.expired.suspended', {
        userId: refund.userId,
        refundId: refund.id,
        refundCreatedAt: refund.createdAt.toISOString(),
      });
      suspended += 1;
    } else {
      logger.info('refund.grace.expired.recovered', {
        userId: refund.userId,
        refundId: refund.id,
      });
      recovered += 1;
    }
  }

  return { scanned: expiredRefunds.length, suspended, recovered };
};
