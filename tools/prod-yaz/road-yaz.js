// YOL (THE ROAD) AÇILIŞI — CANLIYA YAZAR. Reader onayı T23 (2026-09-11 00:50):
// "ilerle yolu aç … 3 kalem için yaz … her şeyi onayladım". Kaynak: LAUNCH_FLAGS_RUNBOOK FAZ-6.
// Ölçüm (road-oku.js, 01:35): basamak tablosu BOŞ · bayrak satırı YOK · 3 aday (hepsi 7. gün) · 0 mühür.
// Adımlar (hepsi idempotent, ikinci koşu no-op):
//   (1) 6 basamak tanımı — dist'teki seed fonksiyonuyla (aynı kaynak, kopya değil), sonra active=true
//   (2) STREAK_MILESTONES_ENABLED enabled=true rollout=100 — servisin upsertFlag'iyle (Redis önbelleğini o boşaltır)
//   (3) backfill: longestStreak ≥ basamak olan kalıcı, bot-olmayan oyunculara retro satır
//       (retro:true · sealedAt = ceremonyShownAt = now → tören yok, kart "Tanındı" der) — skipDuplicates
// Argüman: KURU (varsayılan) yalnız sayar/plan basar; YAZ ile yazar.
const prisma = require('/home/ubuntu/CryptoHighwayServer/dist/core/config/db').default;
const { seedStreakMilestones } = require('/home/ubuntu/CryptoHighwayServer/dist/seed/streak-milestones.seed');
const bayrakServisi = require('/home/ubuntu/CryptoHighwayServer/dist/features/configuration/feature-flag.service');
const { setSecureContext } = require('/home/ubuntu/CryptoHighwayServer/dist/core/config/context');
const YAZ = process.argv.includes('YAZ');
const GUNLER = [7, 30, 90, 365, 730, 1280];

(async () => {
  const oku = async () => ({
    basamak: await prisma.streakMilestoneDef.findMany({ select: { day: true, active: true }, orderBy: { day: 'asc' } }),
    bayrak: await prisma.featureFlag.findUnique({
      where: { key: 'STREAK_MILESTONES_ENABLED' }, select: { enabled: true, rolloutPercent: true },
    }),
    muhur: await prisma.userStreakMilestone.count(),
  });
  console.log('ÖNCE', JSON.stringify(await oku()));

  if (YAZ) {
    await seedStreakMilestones(prisma); // (1) tanımlar — active'a dokunmaz
    const u = await prisma.streakMilestoneDef.updateMany({ where: { day: { in: GUNLER } }, data: { active: true } });
    console.log('BASAMAK active=true', u.count);
    // (2) bayrak — servis yolu: ADMIN izni ister, önbelleği boşaltır, kendi logunu yazar
    await setSecureContext({ userId: 'ops:road-yaz', roles: ['ADMIN'], permissions: [] }, async () => {
      const f = await bayrakServisi.upsertFlag({
        key: 'STREAK_MILESTONES_ENABLED', enabled: true, rolloutPercent: 100,
        description: 'THE ROAD — streak merdiveni; işaret+kayıt, HİÇBİR para birimi vermez',
      });
      console.log('BAYRAK', JSON.stringify({ key: f.key, enabled: f.enabled, rolloutPercent: f.rolloutPercent }));
    });
  }

  // (3) backfill — scripts/backfill-streak-milestones.ts aynası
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
  console.log('SONRA', JSON.stringify(await oku()));
  await prisma.$disconnect();
  process.exit(0);
})().catch(e => { console.error('HATA', String(e && e.message ? e.message : e).slice(0, 300)); process.exit(1); });
