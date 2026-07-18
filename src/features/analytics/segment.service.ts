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

  await prisma.configuration.upsert({
    where: { key: 'kpi:daily' },
    update: { data: { date: prevStart.toISOString().slice(0, 10), ...kpi } },
    create: { key: 'kpi:daily', data: { date: prevStart.toISOString().slice(0, 10), ...kpi } },
  });
  logger.info('kpi.daily.rollup', kpi);
  return kpi;
}
