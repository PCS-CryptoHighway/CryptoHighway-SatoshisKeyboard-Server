import prisma from '../../core/config/db';
import { addMonthsUTC } from './grant/month-index';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import logger from '../../core/config/logger';
import storeProviderService from '../store-provider';
import { PaymentProvider, Prisma, SubscriptionStatus } from '@prisma/client';
import { getSecureContext } from '../../core/config/context';
import {
  grantTierRewards,
  type TierLevel,
} from './grant/subscription-grant.service';
import { SubscriptionGrantReason } from '@prisma/client';
import { ensurePermission } from '../../core/services/permission.service';
import {
  abonelikBaglandiginiBildir,
  arsivdenDirilt,
  ilkPaketArsivdeVerilmis,
} from './abonelik-arsivi';
import { abonelikAktifMi } from './subscription.predicate';
import { islemKilidi, islemiGorulduYaz, type MagazaIslemi } from './grant/islem-defteri';

/**
 * Restore subscription from Google Play
 * Called when user reinstalls app or changes device
 * Validates purchase with Google Play API and creates/updates UserSubscription
 */
/**
 * 🔴 GERİ YÜKLEMEDE HOŞ GELDİN PAKETİ (6.34 · 2026-09-07).
 *
 * ═══ BU BİR YORUMUN MEKANİZMAYA DÖNÜŞMESİDİR ═════════════════════════════
 * 2026-08-21'de bu dosyaya şu düşülmüştü: geri yükleme aboneliği ve ROLÜ
 * veriyor ama `grantTierRewards`ı HİÇ çağırmıyor ⇒ ilk satın alma sunucuya
 * hiç düşmediyse (istemci çöktü / yeniden kurulum) oyuncu **ödediği paketi
 * ASLA ALMAZ**. Düzeltme ertelendi ve gerekçesi yazıldı:
 *   *"bu uç YALNIZ Google … ve iOS istemcisi `/subscriptions/restore`
 *     ADRESİNİ HİÇ ÇAĞIRMIYOR (ölçüm: 0 isabet) … bugün hiçbir oyuncu bu
 *     yoldan geçemez."*
 *
 * ⚠ O GEREKÇE ÇÜRÜDÜ (2026-09-07 ölçümü). Ölçüm yalnız **iOS**a bakmıştı;
 * RN (Android) istemcisi bu ucu ÇAĞIRIYOR:
 *   `CryptoHighwayRN/src/services/subscription/subscription.service.ts`
 * Yani "ulaşılamaz" güvencesi bir kablolama kazasıydı, bir garanti değil —
 * ve RN yayına çıktığı gün ödeyen oyuncu sessizce paketini kaybederdi
 * ([[feedback_hatirlamak_mekanizma_degil]]: kusur ikinci kez olduysa ilk
 * çözüm YORUMDU).
 *
 * ⚠ ANAHTAR NEDEN `FIRST_PURCHASE#0`: satın alma yolu da aynı anahtarı
 * kullanır (`subscriptionId, FIRST_PURCHASE, monthIndex 0` unique) ⇒ çifte
 * teslim **yapısal olarak imkânsızdır**. `RESTORE` diye ayrı bir sebep
 * kullanmak iki ayrı anahtar üretir ve aynı paketi İKİ KEZ verirdi
 * ([[feedback_idempotency_kapsami]]). Bu, 08-21 notunun kendi reçetesidir.
 *
 * ⚠ FİYAT UYDURULMAZ: Google adaptörü `validate()` içinde tutar döndürmüyor.
 * Katalog fiyatıyla doldurmak tahmini ölçüm gibi sunmak olurdu; alan NULL
 * kalır ve okuyucular onu "tutarı bilinmeyen" diye SAYAR.
 */
const geriYuklemedePaketiVer = async (
  userId: string,
  tierLevel: number,
  subscriptionId: string,
  originalTransactionId: string,
  /** Geri yüklenen jetonun doğrulanmış İŞLEM kimliği (`validationResult.transactionId`). */
  islemKimligi: string,
  tx: Prisma.TransactionClient,
): Promise<void> => {
  if (!(tierLevel >= 1 && tierLevel <= 4)) return;
  // 🔴 #533 — paket, geri yüklenen MAĞAZA İŞLEMİNE bağlanır. Bu ucun teslim
  // ettiği işlem satın alma ucundan yeniden sunulduğunda ikinci bir paket
  // üretemez; satın alma ucunun teslim ettiği işlem de burada ikinci kez
  // paket alamaz (`grant/islem-defteri.ts`).
  const islem: MagazaIslemi = {
    platform: PaymentProvider.GOOGLE,
    transactionId: islemKimligi,
    originalTransactionId,
    kaynak: 'restore',
  };
  // 🔴 #382 · KARAR 183 (a) — ilk satın alma paketi MAĞAZA KİMLİĞİ başına bir kez.
  //
  // Aşağıdaki `FIRST_PURCHASE#0` anahtarı çifte teslimi SATIR başına engeller;
  // hesap silinince satır da anahtar da gider. Silinen hesaptan geri kurulan
  // satırın grant defteri boştur ⇒ bu "kendini onaran" çağrı paketi İKİNCİ
  // kez verirdi (izole DB'de ölçüldü). "Verildi" bilgisinin kalan tek kaydı
  // silme arşividir. Arşiv "verilmedi" diyorsa (ilk teslim hiç olmamışsa)
  // paket burada teslim edilir — 6.34'ün onardığı hâl aynen korunur.
  if (await ilkPaketArsivdeVerilmis(tx, PaymentProvider.GOOGLE, originalTransactionId)) {
    logger.info('subscription.restore.firstGrantSkipped.archived', {
      subscriptionId,
      originalTransactionId,
    });
    // #533 — işlem bu uçta değerlendirildi (paketi silinen hesaba verilmişti).
    await islemiGorulduYaz(tx, islem);
    return;
  }
  await grantTierRewards(
    userId,
    tierLevel as TierLevel,
    {
      reason: SubscriptionGrantReason.FIRST_PURCHASE,
      subscriptionId,
      monthIndex: 0,
      islem,
    },
    tx,
  );
};

export const restoreSubscription = async (data: { purchaseToken: string; productId: string }) => {
  try {
    ensurePermission('subscription/PURCHASE', { allowRoles: ['USER'] });
    const ctx = getSecureContext();
    if (!ctx) {
      throw new HttpError(401, 'Unauthorized');
    }

    const userId = ctx.userId;
    // MİSAFİR B1: restore TESLİM yoludur — parası alınmış ürün kimin adına
    // geldiyse ona teslim edilir; burada kapı ASLA olmaz (para kaybı sınıfı).
    //
    // ✅ KAPANDI (2026-09-07, 6.34). Aşağıdaki 08-21 notu TARİHÇE olarak
  // duruyor; tarif ettiği açık `geriYuklemedePaketiVer` ile kapatıldı ve
  // notun kendi reçetesi (FIRST_PURCHASE#0) birebir uygulandı.
  // 🔴 VE NOTUN GÜVENLİK GEREKÇESİ ÇÜRÜKTÜ: "hiçbir oyuncu bu yoldan
  // geçemez" ölçümü yalnız iOS'a bakmıştı; RN (Android) istemcisi bu ucu
  // ÇAĞIRIYOR (`CryptoHighwayRN/src/services/subscription/subscription.service.ts`).
  // Yani ulaşılamazlık bir kablolama kazasıydı, bir garanti değil.
  //
  // ⚠ ÖLÇÜLDÜ VE KAYDA GEÇTİ (2026-08-21) — O GÜNÜN NOTU (bugün KAPALI):
    // Bu yol aboneliği ve ROLÜ geri veriyor, ama `grantTierRewards`ı HİÇ
    // çağırmıyor (import bile edilmiyor). Yani ilk satın alma sunucuya hiç
    // düşmemişse (istemci çöktü / yeniden kurulum) oyuncu restore eder,
    // aboneliği ve rolü olur, ama HOŞ GELDİN PAKETİNİ ASLA ALMAZ — yukarıdaki
    // kuralın kendi ihlali. `SubscriptionGrantReason.RESTORE` enum'u da tüm
    // kod tabanında 0 çağrıya sahip (ölü).
    //
    // (O GÜN) NEDEN ERTELENDİ: bu uç YALNIZ Google (`PaymentProvider.GOOGLE`
    // sabit, arama `googleProductId` ile) ve iOS istemcisi `/subscriptions/restore`
    // ADRESİNİ HİÇ ÇAĞIRMIYOR (ölçüm: 0 isabet). Android yapılmıyor → bugün
    // hiçbir oyuncu bu yoldan geçemez. Ulaşılamayan koda müdahale, kazanç
    // olmadan risk ekler. **Apple restore hattı yazıldığı gün bu paragraf
    // ilk okunacak yerdir:** doğru düzeltme `grantTierRewards(..., {
    // reason: FIRST_PURCHASE, monthIndex: 0 })` çağırmaktır — RESTORE enum'u
    // DEĞİL, çünkü FIRST_PURCHASE#0 satın alma yoluyla AYNI idempotency
    // anahtarını paylaşır ve çifte teslimi yapısal olarak imkânsız kılar.
    const { purchaseToken, productId } = data;

    logger.debug('subscription.restore.start', { userId, productId });

    // Find StoreProduct by googleProductId
    const storeProduct = await prisma.storeProduct.findFirst({
      where: { googleProductId: productId },
      include: {
        subscriptionPlans: true,
      },
    });

    if (!storeProduct) {
      throw new HttpError(404, 'Store product not found for this product ID');
    }

    if (storeProduct.subscriptionPlans.length === 0) {
      throw new HttpError(400, 'Store product has no subscription plan');
    }

    const subscriptionPlan = storeProduct.subscriptionPlans[0];

    // Validate purchase with Google Play API
    const validationResult = await storeProviderService.validate({
      provider: PaymentProvider.GOOGLE,
      token: purchaseToken,
      productId: productId,
    });

    if (!validationResult.success || !validationResult.isValid) {
      throw new HttpError(
        400,
        'Subscription restore validation failed',
        {
          validationError: validationResult.error,
          transactionId: validationResult.transactionId,
        },
        'SUBSCRIPTION_RESTORE_VALIDATION_ERROR',
      );
    }

    const originalTransactionId =
      validationResult.originalTransactionId || validationResult.transactionId;

    // Get subscription details from Google Play for expiry date
    const subDetails = await storeProviderService.getSubscriptionDetails(
      PaymentProvider.GOOGLE,
      purchaseToken,
      productId,
    );

    let expiresAt: Date | null = null;
    let isAutoRenewing = true;

    if (subDetails) {
      expiresAt = new Date(subDetails.expiryTimeMillis);
      isAutoRenewing = subDetails.autoRenewing;
    } else {
      // Fallback: calculate expiry based on plan duration
      //
      // 🔴 AYNI KUSURUN İKİZİ (2026-08-22): burada da `setMonth` vardı ve
      // ay sonlarında gün taşırıyordu (31 Ocak + 1 ay → 3 Mart). Sağlayıcı
      // bitişi vermediğinde bile tahminimiz TAKVİME uymalı; kırpma kuralı
      // `month-index.ts#addMonthsUTC`te tek yerde yaşıyor.
      if (subscriptionPlan.duration === 'MONTHLY') {
        expiresAt = addMonthsUTC(new Date(), 1);
      }
    }

    // Check if user already has this subscription
    const kayitliAbonelik = await prisma.userSubscription.findUnique({
      where: { originalTransactionId },
      include: {
        subscriptionPlan: true,
      },
    });

    // GÜVENLİK (audit HIGH): bu originalTransactionId BAŞKA bir hesaba aitse, çağıran
    // onun aboneliğini/rolünü güncelleyemez. Restore yalnız KENDİ satın almanı geri yükler.
    // Önceden existingSubscription.userId üzerinden işlem yapılıyor, ctx.userId ile
    // karşılaştırılmıyordu → başkasının aboneliğini manipülasyon riski.
    if (kayitliAbonelik && kayitliAbonelik.userId !== userId) {
      throw new HttpError(
        409,
        'This purchase is associated with a different account',
        undefined,
        'RESTORE_OWNERSHIP_MISMATCH',
      );
    }

    // ═══ 🔴 #382 · SİLİNEN HESABIN ABONELİĞİ ARŞİVDEN GERİ KURULUR ═══
    // (DERSLER KARAR 183, 2026-11-27 — `subscription-purchase.service`in ikizi)
    //
    // Canlı satır yoksa ama silme arşivinde bu mağaza kimliği varsa, abonelik
    // arşivdeki hâliyle bu hesaba geri kurulur ve aşağıdaki "mevcut abonelik"
    // dalı aynen işler (durum · bitiş · rol). Ödenmiş hak yanmaz; ilk paketi
    // `geriYuklemedePaketiVer`in arşiv kapısı yeniden vermez. Bağlanma sessiz
    // değildir: arşiv satırı damgalanır, oyuncuya bildirim gider (aşağıda).
    const geriKurulan = kayitliAbonelik
      ? null
      : await prisma.$transaction(tx =>
          arsivdenDirilt(tx, {
            userId,
            platform: PaymentProvider.GOOGLE,
            originalTransactionId,
            sunulanIslem: validationResult.transactionId,
            sunulanPlan: subscriptionPlan,
            sunulanUrunId: storeProduct.id,
          }),
        );

    const existingSubscription =
      kayitliAbonelik ??
      (geriKurulan
        ? await prisma.userSubscription.findUnique({
            where: { id: geriKurulan.id },
            include: { subscriptionPlan: true },
          })
        : null);

    if (existingSubscription) {
      // Update existing subscription
      const updatedSubscription = await prisma.$transaction(async tx => {
        // #533 — aynı işlemin eşzamanlı sunumları sıraya girer; satıra
        // dokunmadan ÖNCE (satın alma ucuyla aynı kilit sırası).
        await islemKilidi(tx, PaymentProvider.GOOGLE, validationResult.transactionId);
        const updated = await tx.userSubscription.update({
          where: { id: existingSubscription.id },
          data: {
            status: SubscriptionStatus.ACTIVE,
            expiresAt,
            isAutoRenewing,
            latestTransactionId: validationResult.transactionId,
            // #535 — geri yüklenen işlemin alım anı bilinmiyor: eski değer bu işleme ait değil.
            latestPurchaseAt: null,
            // 0.18 — CANLILIK. Geri yükleme de bir DOĞRULAMA sonucudur;
            // `null` yazılmaz (bilinen bir değeri bilinmeyene çevirmek olurdu),
            // yalnız adaptör söylediyse güncellenir.
            ...(validationResult.isTest == null ? {} : { isTest: validationResult.isTest }),
          },
          include: {
            subscriptionPlan: true,
          },
        });

        // #533 — satırın ESKİ son işlemi deftere geçer (satın alma ucunun
        // ikizi): defterden önce doğmuş satırda o işlemin kaydı yoktur;
        // yazılmasa, yerini bu işleme bıraktıktan sonra satın alma ucundan
        // sunulduğunda "hiç görülmemiş" sayılıp paket üretirdi.
        if (
          existingSubscription.latestTransactionId &&
          existingSubscription.latestTransactionId !== validationResult.transactionId
        ) {
          await islemiGorulduYaz(tx, {
            platform: existingSubscription.platform,
            transactionId: existingSubscription.latestTransactionId,
            originalTransactionId,
            kaynak: 'rotation',
          });
        }

        // Ensure role is assigned
        const roleToAssignId = existingSubscription.subscriptionPlan.roleToAssignId;
        if (roleToAssignId) {
          // yoksa doğar, yarışsız (ON CONFLICT DO NOTHING): boş update'li upsert SELECT + INSERT koşar, eşzamanlı ilk yazımda P2002 atardı.
          await tx.userRole.createMany({ data: { userId: existingSubscription.userId, roleId: roleToAssignId }, skipDuplicates: true });
        }

        // Kendini onaran çağrı: paket zaten verildiyse aynı idempotency
        // anahtarı onu no-op yapar; verilmediyse (satın alma yarıda kaldıysa)
        // oyuncu ödediğini BURADA alır.
        await geriYuklemedePaketiVer(
          existingSubscription.userId,
          updated.subscriptionPlan.tierLevel,
          updated.id,
          originalTransactionId,
          validationResult.transactionId,
          tx,
        );

        logger.info('subscription.restore.updated', {
          subscriptionId: updated.id,
          userId: existingSubscription.userId,
          originalTransactionId,
        });

        return updated;
      });

      // #382 · KARAR 183 (b) — bağlanma sessiz olmaz; yalnız abonelik bu
      // istekten CANLI çıktıysa (şablon "bu hesapta geçerli" der).
      if (geriKurulan && abonelikAktifMi(updatedSubscription, new Date())) {
        abonelikBaglandiginiBildir(userId, originalTransactionId);
      }

      return updatedSubscription;
    }

    // Create new subscription
    const subscription = await prisma.$transaction(async tx => {
      // #533 — aynı işlemin eşzamanlı sunumları sıraya girer (bkz. yukarıdaki dal).
      await islemKilidi(tx, PaymentProvider.GOOGLE, validationResult.transactionId);
      const newSubscription = await tx.userSubscription.create({
        data: {
          userId,
          subscriptionPlanId: subscriptionPlan.id,
          storeProductId: storeProduct.id,
          originalTransactionId,
          latestTransactionId: validationResult.transactionId,
          platform: PaymentProvider.GOOGLE,
          status: SubscriptionStatus.ACTIVE,
          startsAt: new Date(),
          expiresAt,
          isAutoRenewing,
          // 0.18 — CANLILIK (bkz. yukarıdaki not).
          isTest: validationResult.isTest ?? null,
        },
        include: {
          subscriptionPlan: true,
        },
      });

      // Assign role
      const roleToAssignId = subscriptionPlan.roleToAssignId;
      if (roleToAssignId) {
        // yoksa doğar, yarışsız (ON CONFLICT DO NOTHING): boş update'li upsert SELECT + INSERT koşar, eşzamanlı ilk yazımda P2002 atardı.
        await tx.userRole.createMany({ data: { userId, roleId: roleToAssignId }, skipDuplicates: true });

        logger.info('subscription.role.assigned', {
          userId,
          roleId: roleToAssignId,
          subscriptionId: newSubscription.id,
        });
      }

      // 08-21 notunun tarif ettiği TAM VAKA: ilk satın alma sunucuya hiç
      // düşmemiş, oyuncu yeniden kurup geri yüklüyor. Paket burada teslim edilir.
      await geriYuklemedePaketiVer(
        userId,
        subscriptionPlan.tierLevel,
        newSubscription.id,
        originalTransactionId,
        validationResult.transactionId,
        tx,
      );

      logger.info('subscription.restore.created', {
        subscriptionId: newSubscription.id,
        userId,
        originalTransactionId,
      });

      return newSubscription;
    });

    return subscription;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'SubscriptionRestore');
  }
};
