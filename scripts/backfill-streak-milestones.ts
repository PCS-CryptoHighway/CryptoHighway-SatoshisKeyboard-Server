/**
 * THE ROAD — RETRO-UNLOCK (F04 §5.4, 2026-09-10) · TEK SEFERLİK BACKFILL
 *
 * Mevcut oyuncular için: `longestStreak >= 7` olan, misafir/bot olmayan her
 * kullanıcıya `day <= longestStreak` olan AKTİF basamaklar `retro: true` ve
 * `ceremonyShownAt = now()` ile mühürlenir.
 *
 * ⚠ ZORUNLU İKİ ALAN (dokümandan, sebebi yazılı):
 *   · `retro: true` — mühürleme tarihi KAZANMA tarihi değildir; copy bunu söyler
 *     ("Recognized" / "Tanındı", "Earned" DEĞİL).
 *   · `ceremonyShownAt = now()` — 40 günlük bir oyuncu uygulamayı açınca
 *     3 seremoni birden YEMEZ; tanıma sessizdir, kayıt görünürdür.
 *
 * ⚠ PROD'A SATIR YAZAR → yalnız açık onayla (PARK-PROD). Varsayılan KURU KOŞU:
 *   npx tsx scripts/backfill-streak-milestones.ts            → sayar, yazmaz
 *   npx tsx scripts/backfill-streak-milestones.ts --yaz      → yazar
 * Idempotent: @@unique([userId, day]) + skipDuplicates — ikinci koşu 0 yazar.
 */
import prisma from '../src/core/config/db';

async function main(): Promise<void> {
  const yaz = process.argv.includes('--yaz');
  const defs = await prisma.streakMilestoneDef.findMany({ where: { active: true }, orderBy: { day: 'asc' } });
  if (defs.length === 0) {
    console.log('[road-backfill] aktif basamak YOK (StreakMilestoneDef.active=false) — hiçbir şey yapılmadı');
    return;
  }
  const enKucuk = defs[0].day;
  const adaylar = await prisma.userMissionProgress.findMany({
    where: { longestStreak: { gte: enKucuk }, user: { isGuest: false, isBot: false } },
    select: { userId: true, longestStreak: true },
  });
  let yazilan = 0;
  let planlanan = 0;
  const now = new Date();
  for (const a of adaylar) {
    const gunler = defs.filter(d => d.day <= a.longestStreak).map(d => d.day);
    planlanan += gunler.length;
    if (!yaz || gunler.length === 0) continue;
    const r = await prisma.userStreakMilestone.createMany({
      data: gunler.map(day => ({ userId: a.userId, day, retro: true, sealedAt: now, ceremonyShownAt: now })),
      skipDuplicates: true,
    });
    yazilan += r.count;
  }
  console.log(
    `[road-backfill] mod=${yaz ? 'YAZ' : 'KURU'} · aday kullanıcı=${adaylar.length} · planlanan satır=${planlanan} · yazılan=${yazilan} · aktif basamak=${defs.map(d => d.day).join(',')}`,
  );
}

main()
  .catch(err => {
    console.error('[road-backfill] hata', err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
