/**
 * MONEY IN — Founder teklif hunisi raporu (ad hoc).
 *
 *   npx tsx scripts/report-founder-funnel.ts [--days 7]
 *
 * view → tap → success dönüşümü, distinct-user bazında (iOS eventleri:
 * founder_offer_view / founder_offer_purchase_tap / founder_offer_purchase_success).
 * AnalyticsEvent [name, createdAt] index'ini kullanır. Zaman-sıralı katılık
 * (tap'in view'dan sonra olması) v1'de yok — bilinçli basitlik.
 */

import prisma from '../src/core/config/db';

async function main() {
  const daysArg = process.argv.indexOf('--days');
  const days = daysArg > -1 ? Math.max(1, parseInt(process.argv[daysArg + 1] ?? '7', 10)) : 7;
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const rows = await prisma.$queryRaw<
    { viewers: number; tappers: number; buyers: number }[]
  >`
    SELECT
      COUNT(DISTINCT CASE WHEN name = 'founder_offer_view' THEN "userId" END)::int AS viewers,
      COUNT(DISTINCT CASE WHEN name = 'founder_offer_purchase_tap' THEN "userId" END)::int AS tappers,
      COUNT(DISTINCT CASE WHEN name = 'founder_offer_purchase_success' THEN "userId" END)::int AS buyers
    FROM "AnalyticsEvent"
    WHERE name IN ('founder_offer_view', 'founder_offer_purchase_tap', 'founder_offer_purchase_success')
      AND "createdAt" >= ${since}
  `;

  const { viewers, tappers, buyers } = rows[0] ?? { viewers: 0, tappers: 0, buyers: 0 };
  const pct = (a: number, b: number) => (b > 0 ? ((100 * a) / b).toFixed(1) : '—');

  console.log(`Founder funnel — son ${days} gün`);
  console.log(`  viewers : ${viewers}`);
  console.log(`  tappers : ${tappers}  (view→tap ${pct(tappers, viewers)}%)`);
  console.log(`  buyers  : ${buyers}  (tap→buy ${pct(buyers, tappers)}%, view→buy ${pct(buyers, viewers)}%)`);
}

main()
  .catch(e => {
    console.error('RAPOR HATASI:', e.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    process.exit();
  });
