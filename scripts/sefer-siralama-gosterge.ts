/**
 * SEFER SIRALAMA GÖSTERGESİ — KARAR 127 (Blok 419) · 2026-10-23
 *
 * `SK_SEFER_SIRALAMA_ENABLED` ödemeyi artırır (ilk 25: 1 yuva ×1,00 → 2 yuva ×1,50–×3,00).
 * Bayrak ÖLÇÜMLE açılır (OLCUM-418 §5, DOJO «pick an indicator»). Bu betik iki göstergeyi sayar:
 *   ① `Sefer` satırlarında `siralamaYuz > 100` oranı (kırılım gönderimde yazılır, yasa ②)
 *   ② gün başına sefer P1X'i — söz (gönderim günü, `kirilim.toplamP1x`) ve ödenen (toplama günü)
 *
 * YALNIZ OKUR: her sorgu `SET TRANSACTION READ ONLY` işleminin içinde; yazma denemesi DB'de düşer.
 * Yalnız YEREL DB'ye koşar (host localhost/127.0.0.1 değilse çıkar). URL ve parola BASILMAZ;
 * yalnız DB adı basılır.
 *
 *   npx dotenv -e ../Server/.env -- npx ts-node scripts/sefer-siralama-gosterge.ts
 */
import prisma from '../src/core/config/db';

interface Oran { toplam: number; siralamali: number }
interface Gun { gun: string; sefer: number; p1x: string }

async function main(): Promise<void> {
  const url = new URL(process.env.DATABASE_URL ?? 'postgresql://yok/yok');
  if (!['localhost', '127.0.0.1'].includes(url.hostname)) {
    console.error('🔴 Yalnız yerel DB: host yerel değil, koşu reddedildi.');
    process.exit(1);
  }
  console.log(`== Sefer sıralama göstergesi · db=${url.pathname.replace(/^\//, '')} (salt okunur)`);

  const { oran, soz, odenen } = await prisma.$transaction(async tx => {
    await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
    const oran = await tx.$queryRaw<Oran[]>`
      SELECT count(*)::int AS toplam,
             count(*) FILTER (WHERE (kirilim->>'siralamaYuz')::int > 100)::int AS siralamali
      FROM "Sefer"`;
    const soz = await tx.$queryRaw<Gun[]>`
      SELECT to_char(baslangic AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS gun,
             count(*)::int AS sefer,
             coalesce(sum((kirilim->>'toplamP1x')::bigint), 0)::text AS p1x
      FROM "Sefer" GROUP BY 1 ORDER BY 1 DESC LIMIT 30`;
    const odenen = await tx.$queryRaw<Gun[]>`
      SELECT to_char("claimedAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS gun,
             count(*)::int AS sefer,
             coalesce(sum((kirilim->>'toplamP1x')::bigint), 0)::text AS p1x
      FROM "Sefer" WHERE "claimedAt" IS NOT NULL GROUP BY 1 ORDER BY 1 DESC LIMIT 30`;
    return { oran: oran[0], soz, odenen };
  });

  const yuzde = oran.toplam === 0 ? 'ölçülemedi (0 sefer)' : `%${((100 * oran.siralamali) / oran.toplam).toFixed(1)}`;
  console.log(`① siralamaYuz > 100 : ${oran.siralamali} / ${oran.toplam} · ${yuzde}`);
  console.log('② gün başına sefer P1X — söz (gönderim günü):');
  if (soz.length === 0) console.log('   (satır yok)');
  for (const g of soz) console.log(`   ${g.gun} · ${g.sefer} sefer · ${g.p1x} P1X`);
  console.log('② gün başına sefer P1X — ödenen (toplama günü):');
  if (odenen.length === 0) console.log('   (satır yok)');
  for (const g of odenen) console.log(`   ${g.gun} · ${g.sefer} sefer · ${g.p1x} P1X`);
}

main()
  .catch(err => {
    console.error('🔴', String((err as Error)?.message ?? err));
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
