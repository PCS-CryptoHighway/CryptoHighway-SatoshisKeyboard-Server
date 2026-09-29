/**
 * Founder teklif hunisi sorgusu — `report-founder-funnel.ts`in çekirdeği.
 * Betikten ayrıldı ki test edilebilsin (open-season-2.core emsali).
 */

import prisma from '../src/core/config/db';

export type FounderHunisi = { viewers: number; tappers: number; buyers: number };

/**
 * ⚠ SAAT DİLİMİ: `createdAt` `timestamp(3)` (dilimsiz, UTC). Çıplak JS `Date`
 * `timestamptz` bağlanır ve sütun OTURUM dilimiyle yorumlanırdı (Europe/Istanbul
 * → pencere 3 sa kayar). ISO metni `::timestamp` UTC duvar saatini birebir verir
 * (tme.service `ts()` emsali) ve [name, createdAt] indeksini kullanılır tutar.
 */
export async function founderHunisi(since: Date): Promise<FounderHunisi> {
  const rows = await prisma.$queryRaw<FounderHunisi[]>`
    SELECT
      COUNT(DISTINCT CASE WHEN name = 'founder_offer_view' THEN "userId" END)::int AS viewers,
      COUNT(DISTINCT CASE WHEN name = 'founder_offer_purchase_tap' THEN "userId" END)::int AS tappers,
      COUNT(DISTINCT CASE WHEN name = 'founder_offer_purchase_success' THEN "userId" END)::int AS buyers
    FROM "AnalyticsEvent"
    WHERE name IN ('founder_offer_view', 'founder_offer_purchase_tap', 'founder_offer_purchase_success')
      AND "createdAt" >= ${since.toISOString()}::timestamp
  `;
  return rows[0] ?? { viewers: 0, tappers: 0, buyers: 0 };
}
