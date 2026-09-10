// YOL (THE ROAD) — SALT OKUR SAYIM (2026-09-11). `road-ac.js`in KURU yarısının yazma kodu
// taşımayan ikizi: basamak satırları · bayrak · backfill adayları. Hiçbir satır YAZMAZ.
const prisma = require('/home/ubuntu/CryptoHighwayServer/dist/core/config/db').default;
(async () => {
  const defs = await prisma.streakMilestoneDef.findMany({
    select: { day: true, code: true, active: true, rewardClass: true },
    orderBy: { day: 'asc' },
  });
  console.log('BASAMAK', JSON.stringify(defs));
  const bayrak = await prisma.featureFlag.findUnique({
    where: { key: 'STREAK_MILESTONES_ENABLED' },
    select: { key: true, enabled: true, rolloutPercent: true },
  });
  console.log('BAYRAK', JSON.stringify(bayrak));
  const gunler = [7, 30, 90, 365, 730, 1280];
  const adaylar = await prisma.userMissionProgress.findMany({
    where: { longestStreak: { gte: 7 }, user: { isGuest: false, isBot: false } },
    select: { longestStreak: true },
  });
  let planlanan = 0;
  const dagilim = {};
  for (const a of adaylar) {
    const g = gunler.filter(d => d <= a.longestStreak);
    planlanan += g.length;
    for (const d of g) dagilim[d] = (dagilim[d] || 0) + 1;
  }
  console.log('BACKFILL-KURU', JSON.stringify({ aday: adaylar.length, planlanan, basamakBasina: dagilim }));
  console.log('UserStreakMilestone toplam', await prisma.userStreakMilestone.count());
  await prisma.$disconnect();
  process.exit(0);
})().catch(e => { console.error('HATA', String(e).slice(0, 300)); process.exit(1); });
