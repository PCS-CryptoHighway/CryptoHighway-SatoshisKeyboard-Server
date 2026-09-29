import prisma from '../../core/config/db';
import logger, { maskSecret } from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import { PaymentProvider, Prisma, PurchaseStatus, PurchaseType, RefundReason } from '@prisma/client';
import { setSecureContext } from '../../core/config/context';
import { Decimal } from '@prisma/client/runtime/library';
import { ensurePermission } from '../../core/services/permission.service';
import { forceWithDrawFunds } from '../memoryCore/memoryCore.service';
import { clawbackTierRewards } from '../subscription/grant/subscription-grant.service';
import { h2odanCenti } from '../sk-cekirdek/para.rules';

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
        // 🔴 K-4 (2026-08-29): ilişki 1-1 DEĞİL 1-N ve burada YALNIZ
        // yürürlükteki iade çekilir. Eskiden `refund: true` tek satır
        // getiriyordu ve `purchaseId @unique` yüzünden geri alınmış bir
        // iadeden sonra YENİSİ YARATILAMIYORDU (P2002 ⇒ tüm transaction
        // geri sarılır ⇒ para iade edilmiş, item oyuncuda kalmış, Apple
        // sonsuz retry'da). Şemanın kendi yorumu bunun tersini vaat
        // ediyordu; kısıt o vaadi imkânsız kılıyordu.
        refunds: { where: { reversedAt: null } },
      },
    });

    if (!purchase) {
      throw new HttpError(404, 'Purchase not found', { purchaseId: cmd.purchaseId });
    }

    // Zaten refund edilmiş mi?
    // ⚠ Kapı satırın VARLIĞINA değil YÜRÜRLÜKTE olmasına bakar (2026-08-19):
    // geri alınmış (`reversedAt` damgalı) bir iade yeni bir iadeyi engellemez,
    // ama tarih de silinmez. Filtre artık SORGUDA (yukarı bak).
    const yururluktekiIade = purchase.refunds[0];
    if (yururluktekiIade) {
      throw new HttpError(409, 'Purchase already refunded', {
        purchaseId: cmd.purchaseId,
        refundId: yururluktekiIade.id,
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
          const newGoldQty = await itemMiktariniDegistir(
            tx,
            purchase.userId,
            goldItem.id,
            0,
            -decBy,
          );
          quantityAfterRefund = newGoldQty;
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
        } else if (currency === 'H2O') {
          // M2 · S2-e — H2O iadesi GOLD'un ikizi: `UserItem` H2O defterinden
          // düşer (centi, `para.rules`), MemoryCore P1X'e DOKUNMAZ. Harcanmışsa
          // eksiye düşer → aynı grace kuralı.
          const h2oItem = await tx.item.findUnique({
            where: { itemCode: 'H2O' },
            select: { id: true },
          });
          if (!h2oItem) {
            throw new HttpError(500, 'H2O item not found in database');
          }
          refundItemId = h2oItem.id;
          const decBy = h2odanCenti(amount.toNumber());
          const newH2oQty = await itemMiktariniDegistir(
            tx,
            purchase.userId,
            h2oItem.id,
            0,
            -decBy,
          );
          quantityAfterRefund = newH2oQty;
          logger.info('refund.topup.h2o.decremented', {
            userId: purchase.userId,
            centi: decBy,
            newQuantity: newH2oQty,
          });
          if (newH2oQty < 0) {
            resultedInSuspension = true;
            const graceEndsAt = new Date(Date.now() + REFUND_GRACE_PERIOD_MS);
            logger.info('refund.h2o.negative.graceStarted', {
              userId: purchase.userId,
              quantity: newH2oQty,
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
          // Var olan item'dan düş — ATOMİK (araya giren grant silinmez).
          newQuantity = await itemMiktariniDegistir(
            tx,
            purchase.userId,
            refundItemId,
            0,
            -1,
          );
          quantityAfterRefund = newQuantity;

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
              // Bu satır bir BORÇ işaretidir ve iade edilen şey bir NAKİT
              // satın almadır. En kısıtlayıcı köken yazılır — borç satırı
              // ileride pozitife dönerse Gold rayına açılmasın.
              origin: 'PURCHASE',
              acquisition: 'UNKNOWN',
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
          const newQty = await itemMiktariniDegistir(
            tx,
            purchase.userId,
            item.id,
            dec.level,
            -dec.qty,
          );
          quantityAfterRefund = newQty;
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
    const purchase = await satinAlmaBul(PaymentProvider.APPLE, [
      transactionId,
      originalTransactionId,
    ]);
    if (!purchase) {
      // ═══ 🔴 K-3 · ABONELİK CLAWBACK DALI (2026-08-29) ═══════════════════
      //
      // Buradaki eski cümle şuydu: *"Purchase bulunamazsa null: bildirim
      // büyük olasılıkla bir aboneliğe ait (onu yukarıdaki CANCELED yolu
      // zaten işledi) — hata değil."*
      //
      // O cümlenin ilk yarısı doğru, İKİNCİ YARISI YANLIŞTI. CANCELED yolu
      // yalnız `UserSubscription.status`u değiştiriyordu; VERİLEN İÇERİĞE
      // hiç dokunmuyordu. Somut sonuç: Ultimate ($44.99) alan oyuncu
      // ~225.000 Gold + master + parşömen alıyor, Apple'dan iade ediyor,
      // HEPSİNİ KORUYORDU — kataloğun en pahalı ürününde SINIRSIZ
      // TEKRARLANABİLİR bir kaçak (rapor 08 §K-3, "EN AĞIR ekonomi bulgusu").
      //
      // Abonelik grant'ı `Purchase` satırı yazmaz (ve `PurchaseType` enum'ında
      // abonelik değeri yoktur) — yani consumable boğazı bu vakayı YAPISAL
      // OLARAK göremezdi. Doğru kaynak `SubscriptionGrantLog`tur ve clawback
      // onu grant ile AYNI haritadan (`TIER_GRANTS`) tersine çevirir.
      const abonelik = await prisma.userSubscription.findFirst({
        where: { originalTransactionId },
        select: { id: true, userId: true },
      });
      if (abonelik) {
        const ozet = await prisma.$transaction(tx =>
          clawbackTierRewards(abonelik.userId, abonelik.id, tx),
        );
        logger.info('refund.apple.subscription_clawback', {
          originalTransactionId,
          transactionId,
          subscriptionId: abonelik.id,
          ...ozet,
        });
        return null;
      }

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
    // GÜVENLİK (2026-08-22): bu üç çağrı Google Play `purchaseToken`ını DÜZ METİN
    // logluyordu. purchaseToken canlı bir yetkilendirme sırrıdır — Google Play
    // Developer API'sinde satın almayı sorgulamaya/iptale yeter; log dosyasına
    // düşmesi kalıcı sızıntıdır. Artık sha256-ilk-8 parmak izi geçiyor: aynı
    // token'ın üç satırı hâlâ birbirine bağlanabilir, sırrın kendisi çıkmaz.
    // `orderId` ve `productId` AYNEN kalır — destek ve mutabakat onlarla yürür;
    // kör redaksiyon telafiyi imkânsızlaştırırdı.
    logger.info('refund.google.start', {
      purchaseTokenHash: maskSecret(purchaseToken),
      productId,
      orderId,
      notificationType,
    });

    // Purchase'ı transactionId veya originalTransactionId ile bul
    const purchase = await satinAlmaBul(PaymentProvider.GOOGLE, [purchaseToken, orderId]);

    if (!purchase) {
      logger.warn('refund.google.purchase_not_found', {
        purchaseTokenHash: maskSecret(purchaseToken),
        orderId,
      });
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
    logger.error('refund.google.error', {
      error,
      purchaseTokenHash: maskSecret(purchaseToken),
      orderId,
    });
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
  // ═══ 🔴 DÜŞÜLEN DEFTER İLE SORULAN DEFTER FARKLIYDI (2026-08-19) ═══════
  //
  // Eski hâl tipe göre dallanıyordu ve TOPUP dalı `refund.itemId`i HİÇ
  // kullanmıyordu: memoryCore P1X toplamına bakıyordu. Ama `processRefund`
  // GOLD topup'ı **UserItem{GOLD}**'dan düşüyor ve bunu kendi yorumunda
  // gerekçelendiriyor ("GOLD topup'lar UserItem quantity'sine grant edilir,
  // memoryCore değil"). İki farklı defter.
  //
  // Sonucu: canlı kataloğun TAMAMI için makine ölüydü — satılan her topup
  // GOLD dalından geçiyor (prod: 3 TOPUP, üçü de GOLD), yani iade borcu
  // taranırken HİÇBİRİ negatif görünmüyor, satır "recovered" sayılıyor ve
  // askı hiç ateşlenmiyordu. PACK ise hiçbir dala girmiyor, `return false`.
  //
  // Kural artık tipe değil KANITA bakıyor: `Refund.itemId` doluysa o item'ın
  // defterine bakılır (GOLD topup ve ITEM bunu doldurur); yoksa tipe göre
  // uygun deftere düşülür. Tek soru: *"iade neyi eksiye düşürdüyse ORASI hâlâ
  // eksi mi?"*
  if (refund.itemId) {
    const negativeItem = await prisma.userItem.findFirst({
      where: { userId, itemId: refund.itemId, quantity: { lt: 0 } },
    });
    return negativeItem != null;
  }

  if (refund.type === PurchaseType.PACK) {
    // PACK birden fazla item'ı düşürür (gold + itemsJson) ve `Refund` hangi
    // item'lar olduğunu SAKLAMAZ. Bu yüzden soru geniş sorulur: kullanıcının
    // HERHANGİ bir item defteri eksideyse borç ödenmemiştir. Bu kod tabanında
    // negatif `UserItem.quantity` yalnız iade yolundan doğar, yani geniş soru
    // yanlış alarm üretmez.
    const negativeAny = await prisma.userItem.findFirst({
      where: { userId, quantity: { lt: 0 } },
    });
    return negativeAny != null;
  }

  if (refund.type === PurchaseType.TOPUP) {
    // itemId'siz TOPUP = P1X tarafı; ESKİ davranış burada KORUNUR.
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
      // ═══ 🔴 `continue` BAYRAĞI AÇIK BIRAKIYORDU — VE O BİR AÇLIK TUZAĞI
      //     (D-5, 2026-08-31) ═══════════════════════════════════════════
      //
      // Kullanıcı başka bir yolla zaten askıya alınmışsa bu satırın işi
      // BİTMİŞTİR — ama bayrak açık kaldığı için satır **her gün yeniden
      // seçiliyordu** ve `take: 500` penceresinde KALICI yer tutuyordu.
      // `orderBy: createdAt ASC` olduğu için de tam BAŞTA duruyordu.
      //
      // ⇒ Böyle 500 satır birikirse **yeni iadeler hiç taranmaz**: askıya
      // alınması gereken oyuncu alınmaz, telafi eden oyuncunun bayrağı hiç
      // düşmez. Sessiz, birikimli ve kendini gizleyen bir kayıp.
      //
      // 🪞 VE YUKARIDAKİ N-23 YORUMU BUNU YANLIŞ SÖYLÜYORDU:
      // *"tarama kümesi büyümek yerine erir"* — yalnız `recovered` dalı için
      // doğruydu. Bu dal ve askı dalı erimeye HİÇ katkı vermiyordu
      // ([[feedback_vakum_basari]]: yorumun anlattığı ile kodun yaptığı
      // ayrışınca, ayrışmayı kimse görmez).
      //
      // ⇒ Aynı semantik: bir iade ele alındıysa artık "askı adayı" DEĞİLDİR.
      // Denetim izi kaybolmaz — `Refund` satırı ve `user.suspendedAt` durur.
      await prisma.refund.update({
        where: { id: refund.id },
        data: { resultedInSuspension: false },
      });
      logger.info('refund.grace.expired.zatenAskili', {
        userId: refund.userId,
        refundId: refund.id,
        cleared: true,
      });
      continue;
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
      // ⚠ BAYRAK BURADA DA DÜŞER — aynı sebeple: askı UYGULANDIYSA bu iade
      // artık bir "aday" değildir. Düşmezse satır her gün yeniden seçilir ve
      // 500'lük pencerede kalıcı yer tutar (bkz. yukarıdaki blok).
      //
      // ⚠ Sıra ÖNEMLİ: askı ÖNCE yazılır, bayrak SONRA düşer. Tersi olsaydı
      // ve askı yazımı patlasaydı, satır bir daha hiç taranmaz ve oyuncu
      // askıya HİÇ alınmazdı — kaybın sessiz hâli.
      await prisma.refund.update({
        where: { id: refund.id },
        data: { resultedInSuspension: false },
      });
      logger.warn('refund.grace.expired.suspended', {
        userId: refund.userId,
        refundId: refund.id,
        refundCreatedAt: refund.createdAt.toISOString(),
        cleared: true,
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

/**
 * 🔴 İADE GERİ ALINDI — MALI DA GERİ VER (2026-08-19).
 *
 * Apple `REFUND_REVERSED` gönderdiğinde iade İPTAL edilmiştir: para oyuncunun
 * kartından YİNE tahsil edilmiştir. Eski kod bu bildirimde YALNIZ abonelik
 * satırını ACTIVE yapıyordu (`updateSubscriptionStatus`) ve consumable/PACK
 * içeriğine HİÇ dokunmuyordu. Repo genelinde `REFUND_REVERSED` tek yerde
 * geçiyordu — yani geri alınan iadeyi telafi eden hiçbir kod yoktu.
 *
 * Sonuç, "para alındı, mal yok"un aynadaki hâli: `Purchase.status` REFUNDED
 * kalır, düşülen `UserItem.quantity` geri yüklenmez, `Refund` satırı durduğu
 * için sonraki gerçek bir iade de 409'a çarpar. **Oyuncu ödemiştir ve hiçbir
 * şeyi yoktur.**
 *
 * Kredi, borcun AYNI KAYNAĞINDAN hesaplanır (Purchase → topup/caravanItem/pack)
 * — yani düşen ne ise geri konan odur; ayrı bir "ne kadardı" defteri
 * uydurulmaz. İdempotent: `reversedAt` damgalıysa no-op.
 */
/**
 * 🔴 İADE EDİLECEK SATIRI BUL — RASTGELE DEĞİL, ÖNCELİKLİ (2026-08-29, §O-5+§O-6).
 *
 * ═══ İKİ KUSUR, TEK SORGUDA ══════════════════════════════════════════════
 * Üç yerde (Apple iade · Google iade · Apple reverse) aynı desen vardı:
 *
 *     findFirst({ where: { provider, OR: [ …üç aday… ] } })   // orderBy YOK
 *
 * **O-5:** `orderBy` olmadığı için birden fazla satır eşleştiğinde hangisinin
 * iade edileceğini DB planı seçer. Aynı sorgu iki koşumda farklı satır
 * döndürebilir — ve iade edilen şey YANLIŞ satın alma olabilir.
 *
 * **O-6:** adaylardan biri BOŞ DİZE olabiliyordu (`orderId || ''`, ve
 * `Purchase.originalTransactionId` sentinel'i `''`). `{ originalTransactionId:
 * '' }` sentinel taşıyan TÜM satırlarla eşleşir ⇒ rastgele birinin iadesi.
 *
 * ═══ ÇÖZÜM: BOŞ ADAY SORULMAZ, EŞLEŞME ÖNCELİKLİDİR ══════════════════════
 * 1. Boş/undefined adaylar ELENİR — "bilinmiyor" bir arama anahtarı değildir.
 * 2. `transactionId` TAM eşleşmesi önce denenir (en spesifik kimlik).
 * 3. Bulunamazsa `originalTransactionId` denenir.
 * 4. Her adımda `orderBy: { createdAt: 'desc' }` — iki satır varsa EN YENİSİ
 *    seçilir ve bu seçim TEKRARLANABİLİRDİR. Belirlenimsizlik, bir iade
 *    kararının DB planına bırakılması demekti.
 */
async function satinAlmaBul(
  provider: PaymentProvider,
  adaylar: Array<string | undefined | null>,
): Promise<{ id: string; status: PurchaseStatus; userId: string } | null> {
  const temiz = [...new Set(adaylar.filter((a): a is string => !!a && a.trim() !== ''))];
  if (temiz.length === 0) return null;

  // ⚠ SELECT PARAMETRE DEĞİL SABİT — ve bu bir kolaylık değil, bir KURAL.
  // İlk yazımda select bir parametreydi ve dönüş `as T` ile daraltılıyordu.
  // `as` denetlemez, SUSTURUR ([[feedback_cast_iddiadir]]): Prisma'nın gerçek
  // dönüşü ile T arasındaki ayrışmayı derleyici artık göremezdi. Üç çağrının
  // istediği alanların birleşimi zaten üç skalar — sabitlemek hem cast'i
  // gereksiz kılıyor hem dönüşü DERLEYİCİ tarafından çivili bırakıyor.
  for (const alan of ['transactionId', 'originalTransactionId'] as const) {
    const bulunan = await prisma.purchase.findFirst({
      where: { provider, [alan]: { in: temiz } },
      orderBy: { createdAt: 'desc' },
      select: { id: true, status: true, userId: true },
    });
    if (bulunan) return bulunan;
  }
  return null;
}

type RefundTx = Prisma.TransactionClient;

/**
 * 🔴 ITEM MİKTARI ATOMİK DEĞİŞİR — OKU-HESAPLA-YAZ SÖKÜLDÜ (2026-08-29, §K-5).
 *
 * ═══ KUSUR ═══════════════════════════════════════════════════════════════
 * Bu dosyada DÖRT yerde aynı desen vardı:
 *
 *     const yeni = (satir?.quantity ?? 0) - dus;      // JS'te hesapla
 *     await tx.userItem.update({ data: { quantity: yeni } });   // MUTLAK yaz
 *
 * Okuma ile yazma arasındaki pencerede araya giren bir grant (atomik
 * `increment`) **tamamen silinir** — çünkü mutlak yazım onu ezer. READ
 * COMMITTED bunu ENGELLEMEZ: iki transaction farklı satırları değil AYNI
 * satırı okuyup üzerine yazar. PACK dalı bunu bir DÖNGÜDE tekrarladığı için
 * pencere daha da genişti.
 *
 * 🪞 Ve aynı serviste P1X tarafı DOĞRU yapıyordu (`forceWithDrawFunds` satır
 * kilidiyle). Yani doğru desen elin altındaydı, item tarafı almamıştı —
 * kural bir yüzeyde çiviliydi, ikizinde değil
 * ([[feedback_muhur_kapsami_tiptir]]).
 *
 * ⇒ Tek geçiş: `upsert` + atomik `increment`. Delta NEGATİF verilerek düşüm
 * yapılır. Satır yoksa yaratılır (mevcut davranış birebir korunur: yokken
 * düşüm negatif bakiye satırı doğurur ve grace başlatır).
 *
 * @returns işlemden SONRAKİ miktar — negatiflik kontrolü buna bakar.
 */
async function itemMiktariniDegistir(
  tx: RefundTx,
  userId: string,
  itemId: string,
  level: number,
  delta: number,
): Promise<number> {
  const satir = await tx.userItem.upsert({
    where: { user_item_unique_user_item: { userId, itemId, level } },
    update: { quantity: { increment: delta } },
    // İade yolu = nakit satın almanın geri sarımı ⇒ en kısıtlayıcı köken.
    create: { userId, itemId, level, quantity: delta, origin: 'PURCHASE', acquisition: 'UNKNOWN' },
  });
  return satir.quantity;
}

export const reverseRefund = async (purchaseId: string): Promise<{ reversed: boolean }> => {
  const purchase = await prisma.purchase.findUnique({
    where: { id: purchaseId },
    // K-4: yalnız YÜRÜRLÜKTEKİ iade geri alınabilir; zaten geri alınmışlar
    // tarih olarak kalır ve buraya hiç girmez.
    include: { topup: true, caravanItem: true, pack: true, refunds: { where: { reversedAt: null } } },
  });
  // K-4: `refunds` yalnız yürürlüktekini taşır (sorguda filtreli) ⇒ boşsa
  // geri alınacak bir iade yok. Eski `refund.reversedAt` kontrolü artık
  // sorgunun İÇİNDE ve tek yerde.
  const iade = purchase?.refunds[0];
  if (!purchase || !iade) return { reversed: false };

  // 🔴 SAHİPLENME KREDİDEN ÖNCE — ÇİFT KREDİ KAPANDI (2026-08-29, §K-6).
  //
  // Yukarıdaki `if (purchase.refund.reversedAt) return` kontrolü transaction'ın
  // DIŞINDA okunuyordu ve içerideki `refund.update` KOŞULSUZDU. İki eşzamanlı
  // REFUND_REVERSED (Apple retry + elle tetik) ikisi de `reversedAt === null`
  // görür, ikisi de kredi verirdi ⇒ item/gold İKİ KEZ geri yüklenirdi.
  //
  // ⇒ Kazanan, koşullu YAZIMLA belirlenir: `updateMany({ reversedAt: null })`
  // atomiktir; `count === 0` ise başkası aldı ve bu çağrı hiçbir şey
  // kredilemeden çıkar. Kilit değil KOŞUL kullanıldı — aynı satır üzerinde
  // yarışan iki yazımı sıraya sokmanın en dar yolu bu
  // ([[feedback_koruma_zamanlamaya_birakilmaz]]).
  let sahiplenildi = false;
  await prisma.$transaction(async tx => {
    const sahiplenme = await tx.refund.updateMany({
      where: { id: iade.id, reversedAt: null },
      data: { reversedAt: new Date(), resultedInSuspension: false },
    });
    if (sahiplenme.count === 0) {
      logger.info('refund.reverse.already_claimed', { purchaseId: purchase.id });
      return;
    }
    sahiplenildi = true;

    /** Bir item defterine +qty ekler — ATOMİK (K-5 ile aynı tek geçiş). */
    const kredile = async (itemId: string, qty: number, level: number) => {
      await itemMiktariniDegistir(tx, purchase.userId, itemId, level, qty);
    };

    if (purchase.type === PurchaseType.TOPUP && purchase.topup) {
      if (purchase.topup.currency === 'GOLD') {
        const goldItem = await tx.item.findUnique({ where: { itemCode: 'GOLD' } });
        if (goldItem) await kredile(goldItem.id, Number(purchase.topup.amount), 0);
      } else if (purchase.topup.currency === 'H2O') {
        // M2 · S2-e — geri alma da ikiz: centi olarak geri yazılır.
        const h2oItem = await tx.item.findUnique({ where: { itemCode: 'H2O' } });
        if (h2oItem) await kredile(h2oItem.id, h2odanCenti(Number(purchase.topup.amount)), 0);
      }
      // P1X tarafı: `processRefund` memoryCore'a dokunmuyorsa burası da dokunmaz.
    } else if (purchase.type === PurchaseType.ITEM && purchase.caravanItem) {
      await kredile(purchase.caravanItem.itemId, iade.itemQuantity, 0);
    } else if (purchase.type === PurchaseType.PACK && purchase.pack) {
      if (purchase.pack.gold > 0) {
        const goldItem = await tx.item.findUnique({ where: { itemCode: 'GOLD' } });
        if (goldItem) await kredile(goldItem.id, purchase.pack.gold, 0);
      }
      const icerik = (purchase.pack.itemsJson ?? []) as Array<{
        itemCode: string;
        quantity?: number;
        level?: number;
      }>;
      for (const it of icerik) {
        const item = await tx.item.findUnique({ where: { itemCode: it.itemCode } });
        if (item) await kredile(item.id, it.quantity ?? 1, it.level ?? 0);
      }
    }

    await tx.purchase.update({
      where: { id: purchase.id },
      data: { status: PurchaseStatus.COMPLETED },
    });
    // ⚠ `refund.update` BURADAN KALKTI — damga artık transaction'ın İLK
    // adımında, koşullu olarak atılıyor (yukarı bak). Burada ikinci kez
    // yazmak, sahiplenmeyi anlamsız kılardı.
  });

  if (!sahiplenildi) return { reversed: false };

  // İade borcu yüzünden askıya alınmış oyuncu artık borçlu değil.
  const user = await prisma.user.findUnique({
    where: { id: purchase.userId },
    select: { isSuspended: true },
  });
  if (user?.isSuspended) {
    const halaBorclu = await prisma.userItem.findFirst({
      where: { userId: purchase.userId, quantity: { lt: 0 } },
    });
    if (!halaBorclu) {
      await prisma.user.update({
        where: { id: purchase.userId },
        data: { isSuspended: false },
      });
      logger.info('refund.reversed.unsuspended', { userId: purchase.userId, purchaseId });
    }
  }

  logger.info('refund.reversed', { purchaseId, type: purchase.type });
  return { reversed: true };
};

/**
 * Apple köprüsü — `REFUND_REVERSED` bildirimi consumable/PACK satın almasına
 * aitse onu telafi eder. Purchase bulma sorgusu `processAppleRefund` ile
 * BİREBİR aynı (aynı üç transactionId eşleşmesi) — iki yolun farklı satır
 * bulması, telafiyi sessizce yanlış satın almaya uygulamak demek olurdu.
 */
export const reverseAppleRefund = async (
  originalTransactionId: string,
  transactionId?: string,
): Promise<{ reversed: boolean }> => {
  const purchase = await satinAlmaBul(PaymentProvider.APPLE, [
    transactionId,
    originalTransactionId,
  ]);
  if (!purchase) {
    logger.info('refund.reversed.no_consumable_purchase', { originalTransactionId, transactionId });
    return { reversed: false };
  }
  return reverseRefund(purchase.id);
};
