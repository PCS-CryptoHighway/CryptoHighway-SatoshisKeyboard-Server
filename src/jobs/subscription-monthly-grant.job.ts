/**
 * Monthly Subscription Grant Job (plan §10.2 #4).
 *
 * LIFETIME early adopter subscription'larına Apple DID_RENEW webhook gelmez
 * (real purchase değil). Bu cron tüm ACTIVE subscription'ları tarar, aylık
 * tier grant'ın eksiğini kapatır. SubscriptionGrantLog(subscriptionId,
 * MONTHLY_RENEWAL, monthIndex) idempotency ile tekrar-güvenli.
 *
 * Gerçek IAP sub'ları DID_RENEW üstünden grant alır zaten; burada onlara da
 * "güvenlik ağı" rolü oynar — Apple webhook kaçarsa cron yakalar (same idempotency
 * anchor, ikinci grant yok).
 *
 * Çalışma sıklığı: günde 1 kez (scheduler'da `0 3 * * *` UTC 03:00) — grant'ı
 * takvim ayı başına bağlıyoruz; bu cron her gün bakıp "bu ay grant'ı verildi mi"
 * kontrolü yaparak eksiği tamamlar.
 */

import prisma from '../core/config/db';
import logger from '../core/config/logger';
import { SubscriptionStatus, SubscriptionGrantReason } from '@prisma/client';
import { grantTierRewards, TierLevel } from '../features/subscription/grant/subscription-grant.service';
import { addMonthsUTC, computeMonthIndex, grantAnchorOf } from '../features/subscription/grant/month-index';


/**
 * Kullanıcı başına HANGİ satırın aylık grant alacağını seçer.
 *
 * Kural: en yüksek `tierLevel`. Eşitlikte `id` küçük olan (deterministik —
 * iki koşu farklı satır seçerse idempotency anahtarı değişir ve aynı ay
 * İKİNCİ kez ödeme yapılırdı; tam kaçındığımız şey).
 *
 * Süresi geçmiş satırlar seçime GİRMEZ — ana döngüdeki `expiresAt` kapısıyla
 * aynı ölçüt. Aksi hâlde ölü bir Ultimate satırı, canlı bir Basic'i gölgeleyip
 * kullanıcının hak ettiği grant'ı sessizce yutardı.
 */
type GrantAdayi = {
  id: string;
  userId: string;
  expiresAt: Date | null;
  subscriptionPlan: { tierLevel: number };
};

/**
 * SAF SEÇİM KURALI — kullanıcı başına TEK grant satırı. TEK YER.
 *
 * 🔴 F20.8 (2026-09-04): bu kural yalnız cron'da yaşıyordu; webhook yolu
 * (`applyMonthlyGrantForOriginalTx`) Apple hangi satırı bildirirse ONA grant
 * veriyordu — gölgedeki satır olsa bile. İki yol aynı kuralı iki yerde
 * taşısaydı bir gün ayrışırdı ([[feedback_ikiz_ekran]]); o yüzden kural
 * buraya çıkarıldı, cron da webhook da BUNU çağırır. Girdi sıralı (id asc)
 * gelmeli: eşitlikte ilk gelen kalır, determinizm buna bağlı.
 */
export function secimKurali(
  adaylar: readonly GrantAdayi[],
  simdi: Date,
): Map<string, { id: string; tier: number }> {
  const secim = new Map<string, { id: string; tier: number }>();
  for (const a of adaylar) {
    const tier = a.subscriptionPlan.tierLevel;
    if (tier < 1 || tier > 4) continue;
    if (a.expiresAt && a.expiresAt < simdi) continue;
    const mevcut = secim.get(a.userId);
    // `>` (not `>=`) — eşitlikte İLK gelen kalır; liste id'ye göre sıralı
    // olduğu için bu her koşuda aynı satırdır.
    if (!mevcut || tier > mevcut.tier) secim.set(a.userId, { id: a.id, tier });
  }
  return secim;
}

const ADAY_SECIMI = {
  id: true,
  userId: true,
  expiresAt: true,
  subscriptionPlan: { select: { tierLevel: true } },
} as const;

/**
 * TEK kullanıcı için seçilen grant satırı (webhook yolu bunu sorar).
 * `null` ⇒ bu kullanıcının grant alabilecek canlı satırı yok.
 */
export async function grantSatiriSec(userId: string): Promise<string | null> {
  const simdi = new Date();
  const adaylar = await prisma.userSubscription.findMany({
    where: { userId, status: SubscriptionStatus.ACTIVE },
    select: ADAY_SECIMI,
    orderBy: { id: 'asc' },
  });
  return secimKurali(adaylar, simdi).get(userId)?.id ?? null;
}

async function secGrantSatirlari(): Promise<Map<string, string>> {
  const simdi = new Date();
  const adaylar = await prisma.userSubscription.findMany({
    where: { status: SubscriptionStatus.ACTIVE },
    select: ADAY_SECIMI,
    orderBy: { id: 'asc' },
  });

  const secim = secimKurali(adaylar, simdi);

  // 🔴 VAKUM KORUMASI — bu kapının başarısızlığı BAŞARISIYLA aynı şekle sahip.
  // Harita boş dönerse ana döngüdeki `get(userId) !== sub.id` karşılaştırması
  // HER satır için doğru olur ve cron `granted: 0` ile sessizce biter: exit 0,
  // hata yok, ödeme de yok. Grant alabilecek satır varken harita boşsa bu bir
  // ölçüm arızasıdır ve iş DURUR — sessiz sıfırdan iyidir.
  const grantAlabilir = adaylar.some(
    a =>
      a.subscriptionPlan.tierLevel >= 1 &&
      a.subscriptionPlan.tierLevel <= 4 &&
      !(a.expiresAt && a.expiresAt < simdi),
  );
  if (grantAlabilir && secim.size === 0) {
    throw new Error(
      'monthlyGrant: seçim haritası BOŞ ama grant alabilecek satır var — ' +
        'tarama arızalı, bütün grantlar sessizce atlanacaktı.',
    );
  }

  return new Map([...secim].map(([userId, v]) => [userId, v.id]));
}

export async function processMonthlySubscriptionGrants(now: Date = new Date()): Promise<{
  scanned: number;
  granted: number;
  skipped: number;
}> {
  let scanned = 0;
  let granted = 0;
  let skipped = 0;

  // ═══ ÇİFT GRANT KAPISI (2026-08-22, prod ölçümüyle bulundu) ═══════════════
  //
  // İdempotency anahtarı `(subscriptionId, reason, monthIndex)` — yani SATIR
  // başına. Ama bir kullanıcının AYNI ANDA birden fazla ACTIVE satırı olabilir
  // ve olur da: kurucu ödülü `originalTransactionId=null` ömürlük bir Basic
  // satırı yazıyor (`early-user-reward.service`), satın alma yolu ise mevcut
  // satırı YALNIZ `findUnique({ originalTransactionId })` ile arıyor — null'lı
  // hediye satırını hiçbir zaman bulamaz ve İKİNCİ bir satır yaratır.
  // Sonuç: iki ACTIVE satır, ikisi de bu cron'dan ayrı ayrı grant alır.
  //
  // 🔴 PROD KANITI (salt-okur, 2026-08-22): 14 ACTIVE satır / 13 kullanıcı;
  // biri iki satırlı (HEDİYE Basic + ÖDEMELİ Ultimate) ve `SubscriptionGrantLog`
  // o kullanıcı için `ay=1 MONTHLY_RENEWAL` altında **2 kayıt** taşıyor.
  // Bu bir hipotez değil, KAYIT.
  //
  // ⚠ ÖLÇEK BUGÜN KÜÇÜK, LAUNCH'TA SİSTEMATİK: ödül `ilk 10.000 kullanıcıya
  // ömür boyu Basic`. O kohorttan abonelik satın alan HERKES iki satırlı olur.
  //
  // ⚠ HEDİYE SATIRI SİLİNMEZ / EZİLMEZ — vaat "ÖMÜR BOYU Basic". Üst tier
  // biterse Basic yeniden tek başına kalır ve grant almaya devam eder. Kesilen
  // şey satır değil, AYNI AY İÇİNDE İKİNCİ ÖDEME: kullanıcı başına yalnız EN
  // YÜKSEK tier grant alır (üst tier alt tier'ın verdiğini zaten kapsıyor).
  //
  // ⚠ SAYFALAMADAN BAĞIMSIZ OLMALI: `orderBy: id` ile aynı kullanıcının iki
  // satırı FARKLI sayfalara düşebilir; seçimi sayfa içinde yapmak sessizce
  // ikisini de geçirirdi. Bu yüzden karar taramadan ÖNCE, tek haritada verilir.
  const grantEdilecek = await secGrantSatirlari();

  // Sayfalı tarama — büyük sub kitleleri için.
  const PAGE = 500;
  let cursor: string | undefined;

  while (true) {
    const page = await prisma.userSubscription.findMany({
      where: {
        status: SubscriptionStatus.ACTIVE,
      },
      include: { subscriptionPlan: true },
      orderBy: { id: 'asc' },
      take: PAGE,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
    });

    if (page.length === 0) break;
    cursor = page[page.length - 1].id;

    for (const sub of page) {
      scanned++;

      // Tier level doğrulaması.
      const tierLevel = sub.subscriptionPlan.tierLevel;
      if (tierLevel < 1 || tierLevel > 4) {
        skipped++;
        continue;
      }

      // ÇİFT GRANT KAPISI — bu kullanıcı için seçilen satır bu değilse geç.
      // (Tek satırlı kullanıcıda bu koşul asla tetiklenmez.)
      if (grantEdilecek.get(sub.userId) !== sub.id) {
        logger.info('cron:subscription.monthlyGrant.golgedeKaldi', {
          subscriptionId: sub.id,
          userId: sub.userId,
          tierLevel,
          secilen: grantEdilecek.get(sub.userId),
          not: 'aynı kullanıcının daha yüksek tier satırı var — çift grant kesildi',
        });
        skipped++;
        continue;
      }

      // expiresAt expired ise skip (aslında status=EXPIRED olmalı ama güvenlik).
      if (sub.expiresAt && sub.expiresAt < now) {
        skipped++;
        continue;
      }

      const monthIndex = computeMonthIndex(grantAnchorOf(sub), now);
      if (monthIndex < 1) {
        // İlk ay — first-grant zaten purchaseSubscription / tryGrantEarlyUserReward'da atandı.
        skipped++;
        continue;
      }

      // ═══ 🔴 #534 C · DÖNEMİN ÖDEMESİ GÖRÜLMEDEN SIRA İLERLEMEZ ═══════════
      //
      // Sayaç günü sayar, saati değil: 15 Ekim 14:00'te başlayan abonelik
      // 15 Kasım 03:00 cron'unda sıra 1 üretiyordu — dönem 11 saat sonra
      // bitecekken ve ikinci ödeme yokken (izole DB'de ölçüldü: yenilemesi
      // kapalı abonelik `MONTHLY_RENEWAL#1` aldı). Kural: N. ayın paketi, N.
      // dönemin ödemesi satıra yansımışsa verilir; ödenmiş bitiş N. dönemin
      // başlangıcını (çapa + N ay) GEÇMİYORSA o dönem ödenmemiştir. Yenileme
      // geldiğinde bitiş ileri taşınır, ertesi cron paketi verir (bildirim
      // yolu zaten verdiyse defter atlar). Bitişi olmayan satır (kurucu
      // hediyesi · ömürlük) ödeme dönemi taşımaz, eskisi gibi takvimle sayar.
      if (sub.expiresAt && sub.expiresAt.getTime() <= addMonthsUTC(grantAnchorOf(sub), monthIndex).getTime()) {
        logger.info('cron:subscription.monthlyGrant.donemOdenmedi', {
          subscriptionId: sub.id,
          userId: sub.userId,
          monthIndex,
          expiresAt: sub.expiresAt.toISOString(),
        });
        skipped++;
        continue;
      }

      // İdempotency pre-check — log zaten varsa direct skip.
      const existing = await prisma.subscriptionGrantLog.findUnique({
        where: {
          grant_idempotency: {
            subscriptionId: sub.id,
            reason: SubscriptionGrantReason.MONTHLY_RENEWAL,
            monthIndex,
          },
        },
      });
      if (existing) {
        skipped++;
        continue;
      }

      try {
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
        granted++;
      } catch (err) {
        logger.error('cron:subscription.monthlyGrant.failed', {
          subscriptionId: sub.id,
          userId: sub.userId,
          tierLevel,
          monthIndex,
          err: err instanceof Error ? err.message : String(err),
        });
      }
    }

    if (page.length < PAGE) break;
  }

  return { scanned, granted, skipped };
}
