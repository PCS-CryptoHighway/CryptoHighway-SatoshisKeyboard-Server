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

/**
 * İki Date arasındaki tam takvim-ayı farkı. subscription.service.ts ile
 * aynı formül — real IAP (DID_RENEW) ve cron bu dosyadaki ile birebir aynı
 * monthIndex hesaplaması yapar → ikisi birden çalışsa bile aynı anchor,
 * çift grant imkansız.
 */
function computeMonthIndex(startsAt: Date, now: Date): number {
  const months =
    (now.getFullYear() - startsAt.getFullYear()) * 12 + (now.getMonth() - startsAt.getMonth());
  return Math.max(1, months);
}

export async function processMonthlySubscriptionGrants(now: Date = new Date()): Promise<{
  scanned: number;
  granted: number;
  skipped: number;
}> {
  let scanned = 0;
  let granted = 0;
  let skipped = 0;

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

      // expiresAt expired ise skip (aslında status=EXPIRED olmalı ama güvenlik).
      if (sub.expiresAt && sub.expiresAt < now) {
        skipped++;
        continue;
      }

      const monthIndex = computeMonthIndex(sub.startsAt, now);
      if (monthIndex < 1) {
        // İlk ay — first-grant zaten purchaseSubscription / tryGrantEarlyUserReward'da atandı.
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
