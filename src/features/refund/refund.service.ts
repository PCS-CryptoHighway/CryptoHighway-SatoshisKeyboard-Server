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
 * Zero Tolerance Refund System
 *
 * Logic:
 * 1. Bakiye/item kontrolü YAPMA
 * 2. Direkt decrement et
 * 3. Sonuç negatif ise → isSuspended = true
 *
 * NO MERCY, NO WARNINGS
 */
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
        // TOPUP Refund: Decrement memoryCore balance
        const { amount, currency } = purchase.topup;
        refundAmount = amount;
        refundCurrency = currency;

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

        // Negatif bakiye → SUSPEND
        if (newBalance.lt(0)) {
          resultedInSuspension = true;
          await tx.user.update({
            where: { id: purchase.userId },
            data: {
              isSuspended: true,
              suspendedAt: new Date(),
            },
          });

          logger.warn('refund.user.suspended', {
            userId: purchase.userId,
            reason: 'NEGATIVE_BALANCE',
            balance: newBalance.toString(),
          });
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

        // Negatif quantity → SUSPEND
        if (newQuantity < 0) {
          resultedInSuspension = true;
          await tx.user.update({
            where: { id: purchase.userId },
            data: {
              isSuspended: true,
              suspendedAt: new Date(),
            },
          });

          logger.warn('refund.user.suspended', {
            userId: purchase.userId,
            reason: 'NEGATIVE_ITEM_QUANTITY',
            itemId: refundItemId,
            quantity: newQuantity,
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
