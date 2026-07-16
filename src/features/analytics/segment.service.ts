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

  // Purchase'ta fiyat alanı yok — USD, StoreProduct.defaultPrice'tan gelir
  // (topup ya da caravanItem ilişkisi üzerinden). Erken evrede hacim küçük:
  // JS'te per-user toplamak yeterli; ölçek gelince SQL view'a taşınır.
  const purchases = await prisma.purchase.findMany({
    where: { status: 'COMPLETED' },
    select: {
      userId: true,
      createdAt: true,
      topup: { select: { storeProduct: { select: { defaultPrice: true } } } },
      caravanItem: { select: { storeProduct: { select: { defaultPrice: true } } } },
    },
  });

  const lifetimeByUser = new Map<string, number>();
  const recentByUser = new Map<string, number>();
  for (const pu of purchases) {
    const usd =
      pu.topup?.storeProduct.defaultPrice ??
      pu.caravanItem?.storeProduct.defaultPrice ??
      0;
    lifetimeByUser.set(pu.userId, (lifetimeByUser.get(pu.userId) ?? 0) + usd);
    if (pu.createdAt >= sevenDaysAgo) {
      recentByUser.set(pu.userId, (recentByUser.get(pu.userId) ?? 0) + usd);
    }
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
