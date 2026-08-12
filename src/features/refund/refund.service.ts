import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import { PaymentProvider, PurchaseStatus, PurchaseType, RefundReason } from '@prisma/client';
import { setSecureContext } from '../../core/config/context';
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
        pack: true,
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
      } else if (purchase.type === PurchaseType.PACK) {
        // BUG-AVI 1 (2026-08-09) — PACK GERİ ALMA DALI: bu dal yokken PACK
        // iadesi sessizce yalnız REFUNDED yazardı — "para iade edildi, mal
        // kaldı"nın ta kendisi. İçerik (gold + itemsJson) tersine grant edilir;
        // TOPUP-GOLD/ITEM dallarıyla aynı zero-tolerance + grace deseni.
        // Tanım silinmişse (packId SetNull) geri alma HESAPLANAMAZ → açık
        // hata (409): sessiz REFUNDED yazmak yasak, elle karar ister.
        if (!purchase.pack) {
          throw new HttpError(409, 'Pack definition missing — manual refund required', {
            purchaseId: purchase.id,
          });
        }
        refundCurrency = 'GOLD';
        refundAmount = new Decimal(purchase.pack.gold);

        const packItems: Array<{ itemCode: string; quantity?: number; level?: number }> =
          Array.isArray(purchase.pack.itemsJson)
            ? (purchase.pack.itemsJson as Array<{ itemCode: string; quantity?: number; level?: number }>)
            : [];

        // Gold + item'lar tek desenle düşülür: satır varsa azalt, yoksa
        // negatif oluştur; herhangi biri negatife düşerse grace başlar.
        const decrements: Array<{ itemCode: string; qty: number; level: number }> = [];
        if (purchase.pack.gold > 0) {
          decrements.push({ itemCode: 'GOLD', qty: purchase.pack.gold, level: 0 });
        }
        for (const it of packItems) {
          decrements.push({ itemCode: it.itemCode, qty: it.quantity ?? 1, level: it.level ?? 0 });
        }

        for (const dec of decrements) {
          const item = await tx.item.findUnique({
            where: { itemCode: dec.itemCode },
            select: { id: true },
          });
          if (!item) {
            // İçerik item'ı üretimde yok — grant hiç teslim edilmemiş
            // olabilir (H4 sınıfı); düşülecek şey de yok. Kayda geç, devam.
            logger.warn('refund.pack.item_code_missing', {
              purchaseId: purchase.id,
              itemCode: dec.itemCode,
            });
            continue;
          }
          const userItem = await tx.userItem.findUnique({
            where: {
              user_item_unique_user_item: {
                userId: purchase.userId,
                itemId: item.id,
                level: dec.level,
              },
            },
          });
          const newQty = (userItem?.quantity ?? 0) - dec.qty;
          quantityAfterRefund = newQty;
          if (userItem) {
            await tx.userItem.update({ where: { id: userItem.id }, data: { quantity: newQty } });
          } else {
            await tx.userItem.create({
              data: {
                userId: purchase.userId,
                itemId: item.id,
                level: dec.level,
                quantity: newQty,
              },
            });
          }
          if (newQty < 0) {
            resultedInSuspension = true;
            logger.info('refund.pack.negative.graceStarted', {
              userId: purchase.userId,
              itemCode: dec.itemCode,
              quantity: newQty,
            });
          }
        }
        logger.info('refund.pack.reversed', {
          purchaseId: purchase.id,
          packKey: purchase.pack.key,
          gold: purchase.pack.gold,
          items: packItems.length,
        });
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
 * Webhook bağlamı için SERVICE kimliğiyle koşturucu — BUG-AVI 1 yan bulgusu:
 * webhook rotaları authenticator ÖNÜNDE mount'lu, SecureContext YOK →
 * processRefund'un ensurePermission'ı 401 fırlatıyordu (Google RTDN yolu
 * Android kapalı olduğu için uyuyan kırıktı). Webhook kaynak doğrulaması
 * kendi katmanında (Apple JWS imzası / Pub/Sub shared-secret) — burada
 * yalnız iç yetki bağlamı kurulur.
 */
const processRefundAsService = (cmd: ProcessRefundCommand): Promise<RefundResult> =>
  setSecureContext(
    { userId: 'service:store-webhook', roles: ['SERVICE'], permissions: [] },
    () => processRefund(cmd),
  ) as Promise<RefundResult>;

/**
 * BUG-AVI 1 (2026-08-09) — APPLE İADE KÖPRÜSÜ. iOS-only launch'ta gerçek
 * iadelerin %100'ü Apple'dan gelir; REFUND/REVOKE webhook'u bugüne dek
 * yalnız abonelik satırını CANCELED yapıyordu — consumable (TOPUP/ITEM/
 * PACK) iadesi HİÇBİR ŞEYİ geri almıyordu: para iade, Gold/item cepte,
 * iade-borcu (grace/suspend) makinesi hiç ateşlenmiyordu. Bu köprü Google
 * RTDN ile AYNI boğaza (processRefund) bağlar.
 * Purchase bulunamazsa null: bildirim büyük olasılıkla bir aboneliğe ait
 * (onu yukarıdaki CANCELED yolu zaten işledi) — hata değil.
 */
export const processAppleRefund = async (
  originalTransactionId: string,
  transactionId?: string,
): Promise<RefundResult | null> => {
  try {
    const purchase = await prisma.purchase.findFirst({
      where: {
        provider: PaymentProvider.APPLE,
        OR: [
          { transactionId: transactionId ?? originalTransactionId },
          { transactionId: originalTransactionId },
          { originalTransactionId },
        ],
      },
      select: { id: true, status: true },
    });
    if (!purchase) {
      logger.info('refund.apple.no_consumable_purchase', {
        originalTransactionId,
        transactionId,
      });
      return null;
    }
    if (purchase.status === PurchaseStatus.REFUNDED) {
      logger.info('refund.apple.already_refunded', { purchaseId: purchase.id });
      return null;
    }
    return await processRefundAsService({
      purchaseId: purchase.id,
      reason: RefundReason.APPLE_REFUND,
    });
  } catch (error) {
    logger.error('refund.apple.error', { error, originalTransactionId, transactionId });
    throw error;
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

    // Uyuyan 401 kırığı: webhook bağlamında processRefund SERVICE
    // kimliğiyle koşar (üstteki sarmalayıcı gerekçesi).
    return processRefundAsService({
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
    // N-23: sınır. Bayrak artık kapandığı için küme kendiliğinden erir; yine
    // de tek turda sınırsız satır çekmek gözetimsiz bir iş için doğru değil.
    // Kalanlar bir sonraki günün turunda ele alınır (iş idempotent).
    take: 500,
    orderBy: { createdAt: 'asc' },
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
      // ═══ N-23 (2026-08-11) — GECİKMELİ ASKI TUZAĞI KAPATILDI ═══
      //
      // Eski hâl burada YALNIZCA log yazıyordu; `resultedInSuspension`
      // bayrağı açık kalıyordu. Repo genelinde bu bayrağı `false` yapan
      // TEK satır yoktu (yalnız refund anında `true` yazılıyor).
      //
      // Sonuç, ödemiş bir oyuncu için yıkıcıydı:
      //   gün 0  — iade → bakiye negatif → bayrak açılır, 7 gün süre tanınır
      //   gün 8  — oyuncu açığı KAPATMIŞ → burası "recovered" yazar, bayrak AÇIK KALIR
      //   gün 30 — oyuncu oyun içinde normal harcama yapıp tekrar eksiye düşer
      //   gün 31 — bu tur, gün-0'ın ÇOKTAN TELAFİ EDİLMİŞ iadesini yeniden bulur,
      //            `isUserStillNegative` (alakasız bir sebeple) true döner
      //   → HESAP ASKIYA ALINIR.
      //
      // Ve askı geri alınamaz: `auth.ts:66` askılı hesabın HER isteğini
      // kesiyor, kodda `isSuspended: false` yazan hiçbir satır yok. Yani
      // oyuncu, haftalar önce kapattığı bir açık yüzünden, sıradan bir
      // oyun hamlesiyle kalıcı olarak kilitleniyordu.
      //
      // Doğru semantik: "recovered" bir OLAY değil, bir DURUM DEĞİŞİMİdir —
      // iade telafi edildiyse o iade artık askı adayı DEĞİLDİR. Bayrak
      // kapatılır. Yan kazanç: tur idempotent olur (aynı satır her gün
      // yeniden taranmaz) ve tarama kümesi büyümek yerine erir.
      await prisma.refund.update({
        where: { id: refund.id },
        data: { resultedInSuspension: false },
      });
      logger.info('refund.grace.expired.recovered', {
        userId: refund.userId,
        refundId: refund.id,
        cleared: true,
      });
      recovered += 1;
    }
  }

  return { scanned: expiredRefunds.length, suspended, recovered };
};
