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
  const [purchases, packPrices, subGrants] = await Promise.all([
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
        reason: { in: ['FIRST_PURCHASE', 'MONTHLY_RENEWAL'] },
        subscription: { originalTransactionId: { not: null } },
      },
      select: {
        userId: true,
        grantedAt: true,
        subscription: {
          select: {
            storeProduct: { select: { defaultPrice: true, defaultPriceCurrency: true } },
          },
        },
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

  for (const grant of subGrants) {
    const sp = grant.subscription?.storeProduct;
    // Yalnız USD'li gerçek fiyatlar (para birimi karışıklığı toplamı bozmasın).
    if (!sp || sp.defaultPriceCurrency !== 'USD') continue;
    add(grant.userId, sp.defaultPrice, grant.grantedAt);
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
