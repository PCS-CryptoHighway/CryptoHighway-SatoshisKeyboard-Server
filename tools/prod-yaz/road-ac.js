// YOL (THE ROAD) AÇILIŞI — Reader onayı 2026-09-11 ("yolu aç … 3 kalem için yaz … her şeyi onayladım").
// Kaynak: LAUNCH_FLAGS_RUNBOOK FAZ-6 + scripts/backfill-streak-milestones.ts (aynı mantık, prod dist modülleriyle).
// Adımlar: (1) basamak satırları active=true · (2) STREAK_MILESTONES_ENABLED enabled=true rollout=100 ·
// (3) backfill KURU say → YAZ (retro:true · sealedAt=ceremonyShownAt=now · skipDuplicates). Idempotent.
// Argüman: KURU (varsayılan) yalnız sayar; YAZ ile yazar.
const prisma = require('/home/ubuntu/CryptoHighwayServer/dist/core/config/db').default;
const YAZ = process.argv.includes('YAZ');
(async () => {
  const gunler = [7, 30, 90, 365, 730, 1280];
  const defsOnce = await prisma.streakMilestoneDef.findMany({ select: { day: true, active: true }, orderBy: { day: 'asc' } });
  console.log('BASAMAK ÖNCE', JSON.stringify(defsOnce));
  const bayrakOnce = await prisma.featureFlag.findUnique({ where: { key: 'STREAK_MILESTONES_ENABLED' }, select: { key: true, enabled: true, rolloutPercent: true } });
  console.log('BAYRAK ÖNCE', JSON.stringify(bayrakOnce));
  if (YAZ) {
    const u = await prisma.streakMilestoneDef.updateMany({ where: { day: { in: gunler } }, data: { active: true } });
    console.log('BASAMAK active=true', u.count);
    const f = await prisma.featureFlag.upsert({
      where: { key: 'STREAK_MILESTONES_ENABLED' },
      update: { enabled: true, rolloutPercent: 100 },
      create: { key: 'STREAK_MILESTONES_ENABLED', enabled: true, rolloutPercent: 100 },
      select: { key: true, enabled: true, rolloutPercent: true },
    });
    console.log('BAYRAK SONRA', JSON.stringify(f));
  }
  // ── backfill (scripts/backfill-streak-milestones.ts aynası) ──
  const defs = await prisma.streakMilestoneDef.findMany({ where: { active: true }, orderBy: { day: 'asc' } });
  const enKucuk = defs.length ? defs[0].day : Infinity;
  const adaylar = defs.length ? await prisma.userMissionProgress.findMany({
    where: { longestStreak: { gte: enKucuk }, user: { isGuest: false, isBot: false } },
    select: { userId: true, longestStreak: true },
  }) : [];
  const now = new Date();
  let planlanan = 0, yazilan = 0;
  for (const a of adaylar) {
    const g = defs.filter(d => d.day <= a.longestStreak).map(d => d.day);
    planlanan += g.length;
    if (!YAZ || g.length === 0) continue;
    const r = await prisma.userStreakMilestone.createMany({
      data: g.map(day => ({ userId: a.userId, day, retro: true, sealedAt: now, ceremonyShownAt: now })),
      skipDuplicates: true,
    });
    yazilan += r.count;
  }
  console.log('BACKFILL', JSON.stringify({ mod: YAZ ? 'YAZ' : 'KURU', aktifBasamak: defs.map(d => d.day), aday: adaylar.length, planlanan, yazilan }));
  const sayim = await prisma.userStreakMilestone.count();
  console.log('UserStreakMilestone toplam', sayim);
  await prisma.$disconnect(); process.exit(0);
})().catch(e => { console.error('HATA', String(e).slice(0, 300)); process.exit(1); });
