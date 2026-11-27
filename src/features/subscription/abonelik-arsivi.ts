/**
 * ABONELİK ARŞİVİ — silinen hesabın aboneliği iz bırakır; aynı mağaza hesabıyla
 * açılan yeni hesaba "satırı hiç silinmemiş gibi" geri kurulur.
 * (DERSLER KARAR 183 · sk-orkestra #382, 2026-11-27)
 *
 * ═══ KUSUR (izole DB'de ölçüldü: `tests/subscription/silinen-hesap-abonelik-arsivi.test.ts`) ═══
 * `UserSubscription` ve `SubscriptionGrantLog` `User`a `onDelete: Cascade`
 * bağlıdır; abonelik yolu `Purchase` yazmadığı için `PurchaseArchive`a da iz
 * düşmez. Hesap silinince aboneliğin mağaza kimliği (`originalTransactionId`)
 * ve grant çapaları (`subscriptionId · reason · monthIndex`) iz bırakmadan
 * gidiyordu ⇒ yeni hesap aynı işlemi gönderince doğrulama onu hiç görülmemiş
 * bir abonelik sanıp İLK SATIN ALMA PAKETİNİ yeniden veriyordu.
 *
 * ═══ KURAL — tek cümle ═════════════════════════════════════════════════════
 * Silme aboneliğin HAFIZASINI silmez. Yeni hesap aynı mağaza kimliğini
 * sunduğunda satır arşivdeki hâliyle geri kurulur ve doğrulama yolunun MEVCUT
 * dalları (tekrar · yükseltme · süresi geçmiş dönüş) aynen işler:
 *   · aynı işlem yeniden sunulduysa paket yok (karşılığı teslim edilmişti);
 *   · silinen hesabın görmediği yeni bir ödeme varsa onun paketi verilir;
 *   · ilk satın alma paketi bu mağaza kimliğine İKİNCİ kez verilmez.
 * Ayrı bir karar tablosu YOK — bilerek: yaşayan satırın kurallarının ikinci
 * bir kopyası bir gün ayrışırdı.
 *
 * ═══ GİZLİLİK ══════════════════════════════════════════════════════════════
 * Arşiv satırı hesap kimliği TAŞIMAZ (`PurchaseArchive` ile aynı duruş).
 */
import {
  NotificationTopic,
  PaymentProvider,
  Prisma,
  SubscriptionGrantReason,
  type SubscriptionStatus,
  type UserSubscription,
} from '@prisma/client';
import logger from '../../core/config/logger';
import { sendNotification } from '../notification/notification.service';
import { addMonthsUTC, grantAnchorOf } from './grant/month-index';
import { abonelikAktifMi } from './subscription.predicate';

export const ABONELIK_ARSIV_SEBEBI = 'account_deleted';

/**
 * Hesap silinmeden HEMEN ÖNCE, silmeyle AYNI transaction içinde çağrılır
 * (`user.service.ts` `deleteUser`): arşiv yazılamazsa silme de olmaz.
 *
 * Yalnız MAĞAZA KİMLİĞİ taşıyan satırlar arşivlenir. Hediye satırı (kurucu
 * ödülü, `originalTransactionId: null`) bir satın alma değildir; geri
 * kurulacak bir kimliği yoktur.
 *
 * @returns arşivlenen abonelik sayısı
 */
export async function abonelikleriArsivle(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<number> {
  const abonelikler = await tx.userSubscription.findMany({
    where: { userId, originalTransactionId: { not: null } },
    select: {
      originalTransactionId: true,
      latestTransactionId: true,
      platform: true,
      subscriptionPlanId: true,
      status: true,
      startsAt: true,
      expiresAt: true,
      cancelledAt: true,
      grantAnchorAt: true,
      isAutoRenewing: true,
      isTest: true,
      subscriptionPlan: { select: { tierLevel: true } },
      grantLogs: { select: { reason: true, monthIndex: true, grantedAt: true } },
    },
  });

  const satirlar = abonelikler.flatMap(a => {
    if (!a.originalTransactionId) return [];
    // Geri alınmış (`revokedAt`) grant da SAYILIR: yaşayan satırda çapa
    // geri alınınca boşalmaz, arşivde de boşalmaz.
    const ilkPaket = a.grantLogs.find(
      g => g.reason === SubscriptionGrantReason.FIRST_PURCHASE && g.monthIndex === 0,
    );
    const aylikSiralar = a.grantLogs
      .filter(g => g.reason === SubscriptionGrantReason.MONTHLY_RENEWAL)
      .map(g => g.monthIndex);
    return [
      {
        originalTransactionId: a.originalTransactionId,
        latestTransactionId: a.latestTransactionId,
        platform: a.platform,
        subscriptionPlanId: a.subscriptionPlanId,
        tierLevel: a.subscriptionPlan.tierLevel,
        status: a.status,
        startsAt: a.startsAt,
        expiresAt: a.expiresAt,
        cancelledAt: a.cancelledAt,
        grantAnchorAt: a.grantAnchorAt,
        isAutoRenewing: a.isAutoRenewing,
        isTest: a.isTest,
        firstPurchaseGrantedAt: ilkPaket?.grantedAt ?? null,
        lastMonthlyIndex: aylikSiralar.length > 0 ? Math.max(...aylikSiralar) : null,
        reason: ABONELIK_ARSIV_SEBEBI,
      },
    ];
  });

  if (satirlar.length > 0) {
    await tx.subscriptionArchive.createMany({ data: satirlar });
  }
  return satirlar.length;
}

/**
 * #534 A — CANLI SATIRI OLMAYAN ABONELİĞİN SONLANDIRAN BİLDİRİMİ ARŞİVE YAZILIR.
 *
 * Silinen hesabın aboneliği iade / iptal (`CANCELED`) ya da bitiş (`EXPIRED`)
 * bildirimi aldığında yaşayan satır yoktur; arşiv dokunulmadan kalırsa aynı
 * mağaza kimliğini sunan yeni hesap aboneliği silme anındaki (canlı) hâliyle
 * geri kurar. Satır yaşasaydı yazılacak olan (durum · bitiş · otomatik
 * yenileme kapalı) arşive yazılır; bitiş bilinmiyorsa (`null`) dokunulmaz.
 * @returns güncellenen arşiv satırı sayısı
 */
export async function arsiviSonlandir(
  db: Prisma.TransactionClient,
  originalTransactionId: string,
  status: SubscriptionStatus,
  expiresAt: Date | null,
): Promise<number> {
  const { count } = await db.subscriptionArchive.updateMany({
    where: { originalTransactionId, reboundAt: null },
    data: {
      status,
      isAutoRenewing: false,
      ...(expiresAt ? { expiresAt } : {}),
      ...(status === 'CANCELED' ? { cancelledAt: new Date() } : {}),
    },
  });
  if (count > 0) {
    logger.info('subscription.archive.terminated', { originalTransactionId, status, count });
  }
  return count;
}

/**
 * GERİ KURULAN SATIRIN SAYAÇ ÇAPASI.
 *
 * Aylık paketin çift verilmesini `SubscriptionGrantLog` (`subscriptionId ·
 * MONTHLY_RENEWAL · monthIndex`) engeller; o satırlar silmeyle gitti. Çapa
 * AYNEN taşınsaydı sayaç teslim edilmiş ayın sırasını yeniden üretir, defterde
 * karşılığı olmadığı için cron (`subscription-monthly-grant.job`) o ayın
 * paketini yeni hesaba İKİNCİ kez verirdi. Çapa yeni baştan (bugün) kurulsaydı
 * faturalama gününden kayar, Apple yenileme bildirimi sırayı 0 üretir, cron bir
 * ay dolunca 1 üretir: tek ödemeye iki paket.
 *
 * ⇒ Çapa, teslim edilmiş SON ayın başına taşınır: o ay sıra 0 olur (cron ve
 * bildirim yolu vermez), bir sonraki faturalama günü sıra 1 olur.
 */
export function tasinanCapa(arsiv: {
  startsAt: Date;
  grantAnchorAt: Date | null;
  lastMonthlyIndex: number | null;
}): Date | null {
  const sonAy = arsiv.lastMonthlyIndex ?? 0;
  if (sonAy < 1) return arsiv.grantAnchorAt;
  return addMonthsUTC(grantAnchorOf(arsiv), sonAy);
}

/**
 * Geri kurulan satır bu istekten CANLI çıkacak mı — rol kararı bunu okur.
 *
 *  · `tekrar`: sunulan işlem, silinen hesabın en son bildirdiği işlemin
 *    AYNISI. Doğrulama yolu satırı olduğu gibi döndürür ⇒ arşivdeki hâl geçerli.
 *  · tekrar DEĞİLSE doğrulama yolu satırı ACTIVE yazar (yeni işlem).
 *  · `arsivCanli`: tek yüklem (`subscription.predicate.ts` › `abonelikAktifMi`).
 */
export function diriltmeHali(
  arsiv: { latestTransactionId: string | null; status: SubscriptionStatus; expiresAt: Date | null },
  sunulanIslem: string,
  simdi: Date,
): { tekrar: boolean; arsivCanli: boolean; canliOlacak: boolean } {
  const tekrar = arsiv.latestTransactionId !== null && arsiv.latestTransactionId === sunulanIslem;
  const arsivCanli = abonelikAktifMi(arsiv, simdi);
  return { tekrar, arsivCanli, canliOlacak: !tekrar || arsivCanli };
}

/**
 * Arşivde bu mağaza kimliği varsa aboneliği sunan hesaba GERİ KURAR ve satırı
 * döndürür; yoksa `null` (çağıran her zamanki "yeni abonelik" yoluna devam eder).
 *
 * Çağıran, dönen satırı "zaten var olan abonelik" dalına sokar. Bu fonksiyon
 * paket VERMEZ — paket kararı o dalların işidir.
 *
 * ⚠ GEREK-1194 (kullanıcı başına tek ÖDEMELİ aktif satır) burada koşmaz: emsal
 * 21.301 devri de (satırın hesap değiştirmesi) onu koşmaz; hangi satırın canlı
 * olduğu burada bilinmez.
 */
export async function arsivdenDirilt(
  tx: Prisma.TransactionClient,
  o: {
    userId: string;
    platform: PaymentProvider;
    originalTransactionId: string;
    /** Doğrulanmış işlemin kimliği (`validationResult.transactionId`). */
    sunulanIslem: string;
    /** İstekteki ürünün planı. */
    sunulanPlan: { id: string; roleToAssignId: string | null };
    /** İstekteki ürünün `StoreProduct.id`si (UUID). */
    sunulanUrunId: string;
  },
): Promise<UserSubscription | null> {
  // Aynı kimlik birden çok kez silinmiş olabilir (sil → bağla → sil): hafıza
  // EN SON silinen satırdadır.
  const arsiv = await tx.subscriptionArchive.findFirst({
    where: { platform: o.platform, originalTransactionId: o.originalTransactionId },
    orderBy: { archivedAt: 'desc' },
  });
  if (!arsiv) return null;

  const simdi = new Date();
  const hal = diriltmeHali(arsiv, o.sunulanIslem, simdi);

  // Arşivdeki plan hâlâ duruyorsa satır ONUNLA doğar: sunulan plan farklıysa
  // doğrulama yolunun plan değişimi dalı bunu görür (yükseltme paketi dahil).
  // Plan silinmişse sunulan plan yazılır — FK boşa bakamaz.
  const eskiPlan = arsiv.subscriptionPlanId
    ? await tx.subscriptionPlan.findUnique({
        where: { id: arsiv.subscriptionPlanId },
        select: { id: true, storeProductId: true, roleToAssignId: true },
      })
    : null;

  const satir = await tx.userSubscription.create({
    data: {
      userId: o.userId,
      subscriptionPlanId: eskiPlan?.id ?? o.sunulanPlan.id,
      storeProductId: eskiPlan ? eskiPlan.storeProductId : o.sunulanUrunId,
      originalTransactionId: o.originalTransactionId,
      latestTransactionId: arsiv.latestTransactionId,
      platform: o.platform,
      status: arsiv.status,
      startsAt: arsiv.startsAt,
      expiresAt: arsiv.expiresAt,
      cancelledAt: arsiv.cancelledAt,
      grantAnchorAt: tasinanCapa(arsiv),
      isAutoRenewing: arsiv.isAutoRenewing,
      isTest: arsiv.isTest,
    },
  });

  // Rol: satır canlı çıkacaksa. Tekrarda satır arşivdeki planla kalır; yeni
  // işlemde doğrulama yolu sunulan planı yazar. Canlı çıkmayacak satıra rol
  // verilmez — onu geri alacak bir bitiş bildirimi artık gelmeyecektir.
  const rolId = hal.tekrar
    ? (eskiPlan?.roleToAssignId ?? o.sunulanPlan.roleToAssignId)
    : o.sunulanPlan.roleToAssignId;
  if (hal.canliOlacak && rolId) {
    await tx.userRole.createMany({
      data: { userId: o.userId, roleId: rolId },
      skipDuplicates: true,
    });
  }

  // KALICI KAYIT (KARAR 183 b): bağlanma arşiv satırına damgalanır. Hesap
  // kimliği arşive YAZILMAZ; kimin bağladığı canlı satırdadır.
  await tx.subscriptionArchive.update({
    where: { id: arsiv.id },
    data: { reboundAt: simdi },
  });

  // Sessiz kalmaz: bir hakkın hesap değiştirmesi ölçülebilir olmalı
  // (emsal `subscription.purchase.ownershipTransferred`).
  logger.warn('subscription.archive.rebound', {
    subscriptionId: satir.id,
    toUserId: o.userId,
    platform: o.platform,
    originalTransactionId: o.originalTransactionId,
    archiveId: arsiv.id,
    archivedAt: arsiv.archivedAt.toISOString(),
    replay: hal.tekrar,
    archivedLive: hal.arsivCanli,
    firstPurchaseGranted: arsiv.firstPurchaseGrantedAt !== null,
  });

  return satir;
}

/**
 * KARAR 183 (a): ilk satın alma paketi MAĞAZA KİMLİĞİ başına bir kez.
 *
 * Geri kurulan satırın `SubscriptionGrantLog`u boştur (silmeyle gitti); "ilk
 * paket verildi" bilgisinin tek kaydı arşivdir. Kimlik birden çok kez
 * silinmiş olabilir ⇒ HERHANGİ bir arşiv satırı "verildi" diyorsa verilmiştir.
 */
export async function ilkPaketArsivdeVerilmis(
  tx: Prisma.TransactionClient,
  platform: PaymentProvider,
  originalTransactionId: string,
): Promise<boolean> {
  const iz = await tx.subscriptionArchive.findFirst({
    where: { platform, originalTransactionId, firstPurchaseGrantedAt: { not: null } },
    select: { id: true },
  });
  return iz !== null;
}

/**
 * KISA BİLDİRİM (KARAR 183 b · emsal KARAR 19 c): abonelik yeni hesaba SESSİZ
 * bağlanmaz. Yalnız bağlanmanın gerçekleştiği istekte, transaction yazıldıktan
 * SONRA ve yalnız abonelik o istekten CANLI çıktıysa çağrılır — şablon
 * "aboneliğin bu hesapta geçerli" der; bitmiş bir aboneliğin eski işlemini
 * yeniden sunan oyuncuya bu cümle yalan olurdu (o hâlde kayıt ve log kalır).
 * Şablon yoksa ya da tercih kapalıysa servis kendisi susar; bildirim hatası
 * aboneliği düşürmez (emsal `bekleyen-teslim.ts`).
 */
export function abonelikBaglandiginiBildir(userId: string, originalTransactionId: string): void {
  void sendNotification({
    userId,
    topic: NotificationTopic.SYSTEM,
    templateKey: 'subscription_rebound',
  }).catch(err =>
    logger.warn('subscription.archive.rebound.notification_failed', {
      originalTransactionId,
      error: err instanceof Error ? err.message : String(err),
    }),
  );
}
