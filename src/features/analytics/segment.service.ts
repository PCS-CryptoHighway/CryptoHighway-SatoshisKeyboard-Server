/**
 * UserSegment + günlük KPI rollup — FAZ-0 (scheduler cron'u çağırır).
 *
 * spendVelocityFlag: son 7 günde ≥ SPEND_VELOCITY_USD harcayan kullanıcı —
 * master plan guardrail'i: bu bayrak teklifleri GÜÇLENDİRMEZ, BASTIRIR
 * (savunmasız kullanıcı koruması).
 *
 * KPI özeti: AnalyticsEvent üzerinden dünkü DAU/olay kırılımı →
 * Configuration('kpi:daily') + log (dashboard sonraki fazlarda).
 */

import { Prisma } from '@prisma/client';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';

const SPEND_VELOCITY_USD = 100; // 7 günlük pencerede eşik

export async function rollupUserSegments(): Promise<{ updated: number }> {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  // USD kaynakları (2026-07-19 rework — önceden yalnız topup/caravan
  // defaultPrice'ı vardı ve fiyatlar seed'siz olduğundan bayrak süs kalıyordu):
  //  1) TOPUP/ITEM  → StoreProduct.defaultPrice (backfill-store-prices.ts doldurur)
  //  2) PACK        → Purchase.packId → PackDefinition.priceUsd
  //  3) SUBSCRIPTION→ SubscriptionGrantLog (FIRST_PURCHASE + MONTHLY_RENEWAL;
  //     lifetime/early-adopter originalTransactionId=null HARİÇ — ödeme değildir)
  // Erken evrede hacim küçük: JS'te per-user toplama yeterli; ölçek gelince SQL view.
  const [purchases, packPrices, subGrants, plans] = await Promise.all([
    prisma.purchase.findMany({
      where: { status: 'COMPLETED' },
      select: {
        userId: true,
        createdAt: true,
        packId: true,
        topup: { select: { storeProduct: { select: { defaultPrice: true } } } },
        caravanItem: { select: { storeProduct: { select: { defaultPrice: true } } } },
      },
    }),
    prisma.packDefinition.findMany({ select: { id: true, priceUsd: true } }),
    prisma.subscriptionGrantLog.findMany({
      where: {
        // UPGRADE de OKUNUR — ama toplama GİRMEZ, ayrı SAYILIR (aşağıda).
        reason: { in: ['FIRST_PURCHASE', 'MONTHLY_RENEWAL', 'UPGRADE'] },
        subscription: { originalTransactionId: { not: null } },
      },
      select: {
        userId: true,
        grantedAt: true,
        reason: true,
        // 🔴 SATIRIN KENDİ TIER'I — fiyat BURADAN türetilir, aboneliğin
        // GÜNCEL planından değil (aşağıdaki gerekçe).
        tierLevel: true,
        // ÖLÇÜLEN tutar (Apple bildirdi). Varsa tahmini YENER — ama yalnız
        // USD ise, çünkü `lifetimeSpendUsd` USD'dir ve kur yok.
        priceMilliunits: true,
        priceCurrency: true,
        subscription: { select: { startsAt: true } },
      },
    }),
    // tier → USD: satırın yazıldığı andaki kademenin fiyatı.
    prisma.subscriptionPlan.findMany({
      select: {
        tierLevel: true,
        storeProduct: { select: { defaultPrice: true, defaultPriceCurrency: true } },
      },
    }),
  ]);

  const packUsdById = new Map(packPrices.map(p => [p.id, p.priceUsd]));

  const lifetimeByUser = new Map<string, number>();
  const recentByUser = new Map<string, number>();
  const add = (userId: string, usd: number, at: Date) => {
    if (usd <= 0) return;
    lifetimeByUser.set(userId, (lifetimeByUser.get(userId) ?? 0) + usd);
    if (at >= sevenDaysAgo) {
      recentByUser.set(userId, (recentByUser.get(userId) ?? 0) + usd);
    }
  };

  for (const pu of purchases) {
    const usd =
      pu.topup?.storeProduct.defaultPrice ??
      pu.caravanItem?.storeProduct.defaultPrice ??
      (pu.packId ? (packUsdById.get(pu.packId) ?? 0) : 0);
    add(pu.userId, usd, pu.createdAt);
  }

  // ═══ 🔴 ÜÇ KUSUR, VERİ SİLİNMEDEN KAPANDI (2026-08-21) ═══════════════
  //
  // (1) GEÇMİŞ YENİDEN FİYATLANIYORDU. Fiyat `grant.subscription.storeProduct`
  //     ten, yani aboneliğin BUGÜNKÜ planından okunuyordu. Oyuncu Basic'ten
  //     Ultimate'a çıkınca GEÇMİŞTEKİ tüm Basic ayları $44,99'dan yeniden
  //     fiyatlanıyor, LTV bir plan değişikliğiyle yukarı sıçrıyordu. Oysa
  //     defter satırı KENDİ `tierLevel`ini taşıyor — fiyat oradan türetilir.
  //
  // (2) HAYALET SATIRLAR. `computeMonthIndex`teki `Math.max(1, …)` clamp'i
  //     yüzünden HER abonelik, başlangıcının ERTESİ GÜNÜ bir
  //     `MONTHLY_RENEWAL idx=1` satırı alıyordu (prod: 15 satır). Kod artık
  //     üretmiyor ama satırlar defterde DURUYOR ve her biri LTV'ye bir aylık
  //     fiyat EKLİYOR. Bir yenileme, aboneliğin başladığı gün olamaz.
  //     ⚠ VERİ SİLİNMEZ — okuyucu dürüstleşir. Tarihsel kaydın temizlenip
  //     temizlenmeyeceği READER'IN kararıdır; bu servis onu bekleyemez ama
  //     yalan da söyleyemez. Ayrıca AYRI SAYILIR: sayının kendisi bulgudur.
  //
  // (3) UPGRADE ÖDEMESİ GÖRÜNMÜYORDU. Apple yükseltmeyi ANINDA ücretlendirir
  //     ama satırlar `reason` filtresinde yoktu → LTV eksik. Şimdi okunuyor;
  //     ancak Apple ORANTILI (prorated) ücret alır ve o tutar bizde YOK.
  //     Tam fiyattan saymak LTV'yi ŞİŞİRİRDİ. Bu yüzden toplama GİRMEZ,
  //     "tutarı bilinmeyen ödeme" olarak SAYILIR — `SUM(NULL)`ün dokuz satışı
  //     yuttuğu vakanın dersi: bilinmeyen, sıfır gibi sunulmaz.
  const usdByTier = new Map<number, number>();
  for (const pl of plans) {
    const sp = pl.storeProduct;
    if (!sp || sp.defaultPriceCurrency !== 'USD' || sp.defaultPrice <= 0) continue;
    // Aynı tier'da birden çok plan varsa en yükseği alınmaz — İLK kazanır ve
    // çakışma LOGLANIR; sessiz seçim yapılmaz.
    if (usdByTier.has(pl.tierLevel) && usdByTier.get(pl.tierLevel) !== sp.defaultPrice) {
      logger.warn('segment.tierPrice.conflict', {
        tierLevel: pl.tierLevel,
        mevcut: usdByTier.get(pl.tierLevel),
        yeni: sp.defaultPrice,
      });
      continue;
    }
    usdByTier.set(pl.tierLevel, sp.defaultPrice);
  }

  /** Yenileme, aboneliğin başladığı gün OLAMAZ — clamp kusurunun izi. */
  const HAYALET_PENCERE_MS = 36 * 60 * 60 * 1000;
  let hayaletSatir = 0;
  let fiyatiBilinmeyenUpgrade = 0;
  let tierFiyatiCozulemeyen = 0;
  let olculenUsd = 0;
  let tahminiUsd = 0;
  let cevrilemeyenParaBirimi = 0;

  for (const grant of subGrants) {
    if (grant.reason === 'UPGRADE') {
      // Gerçek bir ödeme ama tutarı ORANTILI ve bizde yok.
      fiyatiBilinmeyenUpgrade++;
      continue;
    }
    if (grant.reason === 'MONTHLY_RENEWAL') {
      const basladi = grant.subscription?.startsAt;
      if (basladi && +grant.grantedAt - +basladi < HAYALET_PENCERE_MS) {
        hayaletSatir++;
        continue;
      }
    }
    // ═══ ÖLÇÜM, TAHMİNİ YENER — ama YALNIZ AYNI PARA BİRİMİNDE ══════════
    // `lifetimeSpendUsd` USD'dir. Apple ölçülen tutarı oyuncunun para
    // biriminde bildirir (₺, €…) ve bu depoda DÖVİZ KURU YOK (ölçüldü:
    // `exchangeRate|fxRate|toUsd` → 0 isabet). ₺ bir ödemeyi USD toplamına
    // katmak, uydurma bir kur uydurmaktır — bu satırın engellemek için var
    // olduğu hatanın ta kendisi. Bu yüzden: USD ölçüm KULLANILIR, USD
    // olmayan ölçüm KATALOG tahminine düşer ve AYRI SAYILIR.
    if (grant.priceMilliunits != null && grant.priceCurrency === 'USD') {
      olculenUsd++;
      add(grant.userId, grant.priceMilliunits / 1000, grant.grantedAt);
      continue;
    }
    if (grant.priceMilliunits != null && grant.priceCurrency != null) {
      cevrilemeyenParaBirimi++;
      // Tahmine düşer (aşağıda) — ama sayılır ki "USD sanılmasın".
    }

    const usd = usdByTier.get(grant.tierLevel);
    if (usd == null) {
      tierFiyatiCozulemeyen++;
      continue;
    }
    tahminiUsd++;
    add(grant.userId, usd, grant.grantedAt);
  }

  // LTV'nin ne kadarı ÖLÇÜM, ne kadarı TAHMİN — sayı tek başına okunamaz.
  logger.info('segment.ltv.kaynak', {
    olculenUsd,
    tahminiUsd,
    cevrilemeyenParaBirimi,
    not:
      'olculenUsd = Apple\'ın bildirdiği gerçek USD tutar · tahminiUsd = katalog ' +
      'fiyatından TAHMİN · cevrilemeyenParaBirimi = ölçüm VAR ama USD değil, ' +
      'kur olmadığı için tahmine düşüldü (uydurma kur YASAK).',
  });

  if (hayaletSatir > 0 || fiyatiBilinmeyenUpgrade > 0 || tierFiyatiCozulemeyen > 0) {
    logger.warn('segment.ltv.kapsam', {
      hayaletSatir,
      fiyatiBilinmeyenUpgrade,
      tierFiyatiCozulemeyen,
      not:
        'LTV bu satırları İÇERMEZ. hayaletSatir = clamp kusurunun tarihsel izi ' +
        '(temizlik READER kararı) · fiyatiBilinmeyenUpgrade = gerçek ödeme, ' +
        'orantılı tutar bizde yok · tierFiyatiCozulemeyen = tier→USD eşlenemedi.',
    });
  }

  let updated = 0;
  for (const [userId, lifetime] of lifetimeByUser) {
    const recentSpend = recentByUser.get(userId) ?? 0;
    await prisma.userSegment.upsert({
      where: { userId },
      update: {
        lifetimeSpendUsd: new Prisma.Decimal(lifetime.toFixed(2)),
        spendVelocityFlag: recentSpend >= SPEND_VELOCITY_USD,
        computedAt: new Date(),
      },
      create: {
        userId,
        lifetimeSpendUsd: new Prisma.Decimal(lifetime.toFixed(2)),
        spendVelocityFlag: recentSpend >= SPEND_VELOCITY_USD,
      },
    });
    updated++;
  }

  // ══ BAYRAK BİR DURUMDUR, BİR OLAY DEĞİL (2026-08-12) ═══════════════════
  //
  // Döngü yalnız `lifetimeByUser`daki kullanıcıları günceller — yani bu
  // turda ÖLÇÜLEBİLİR harcaması olanları. Bir oyuncu haritadan düşerse
  // (`add()` `usd <= 0` olanı ATLAR) mevcut `UserSegment` satırına HİÇ
  // dokunulmaz ve eski `spendVelocityFlag: true` sonsuza dek kalır.
  //
  // Bu teorik değil: prod'da `defaultPrice 0` olan AKTİF bir SKU var
  // (F0-B sorgusu, mükerrer starter_pack). O ürünü almış bir oyuncunun
  // harcaması 0 sayılır, kullanıcı haritadan düşer, bayrağı donar.
  //
  // Bedeli: GUARDRAIL #6 bayraklı kullanıcıda teklif rayını TAMAMEN boşaltır
  // (offer-engine.service.ts:9-10). Yani oyuncu, bir daha hiçbir teklif
  // görmez — sessizce, kalıcı olarak, ve kimse fark etmeden.
  //
  // N-23'ün dersi birebir aynıydı: `resultedInSuspension` da temizlenmiyordu
  // ve telafi eden oyuncu haftalar sonra askıya alınıyordu. Bayrak bir
  // DURUMDUR: doğru olmadığı her turda geri alınır.
  const spendersThisRun = [...lifetimeByUser.keys()];
  const cleared = await prisma.userSegment.updateMany({
    where: { userId: { notIn: spendersThisRun }, spendVelocityFlag: true },
    data: { spendVelocityFlag: false, computedAt: new Date() },
  });
  if (cleared.count > 0) {
    logger.info('segment.spendVelocity.cleared', { count: cleared.count });
  }

  return { updated };
}

export async function rollupDailyKpi(): Promise<Record<string, number>> {
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const prevStart = new Date(dayStart.getTime() - 24 * 60 * 60 * 1000);

  const [dauRows, eventCounts] = await Promise.all([
    prisma.analyticsEvent.findMany({
      where: { createdAt: { gte: prevStart, lt: dayStart }, userId: { not: null } },
      distinct: ['userId'],
      select: { userId: true },
    }),
    prisma.analyticsEvent.groupBy({
      by: ['name'],
      where: { createdAt: { gte: prevStart, lt: dayStart } },
      _count: true,
    }),
  ]);

  const kpi: Record<string, number> = { dau: dauRows.length };
  for (const row of eventCounts) kpi[`events.${row.name}`] = row._count;

  // Ö-5 (2026-08-15) — tek satır ÜZERİNE yazılıyordu, tarih serisi
  // kayboluyordu. Artık günlük anahtar (kpi:daily:YYYY-MM-DD) seriyi
  // saklar; 'kpi:daily' son günün aynası olarak geriye-uyumlu kalır.
  const dateKey = prevStart.toISOString().slice(0, 10);
  const payload = { date: dateKey, ...kpi };
  await prisma.configuration.upsert({
    where: { key: `kpi:daily:${dateKey}` },
    update: { data: payload },
    create: { key: `kpi:daily:${dateKey}`, data: payload },
  });
  await prisma.configuration.upsert({
    where: { key: 'kpi:daily' },
    update: { data: payload },
    create: { key: 'kpi:daily', data: payload },
  });
  logger.info('kpi.daily.rollup', kpi);
  return kpi;
}
