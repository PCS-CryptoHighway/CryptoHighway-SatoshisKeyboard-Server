/**
 * SEZON ZİNCİRİ NÖBETİ — CLI kabuğu (2026-08-19).
 *
 *   set -a && . ./.env && set +a && npx tsx scripts/season-chain-check.ts
 *
 * Mantık `src/features/season/season-chain.service.ts` içinde yaşıyor —
 * `/health` de onu çağırıyor. Burası yalnız basar ve uyuşmazlıkta exit 1.
 * (Gerekçe orada yazılı: `tsconfig.include=['src']`, scripts derlenmiyor.)
 */
import prisma from '../src/core/config/db';
import { seasonChainFindings } from '../src/features/season/season-chain.service';

async function main(): Promise<void> {
  const bulgular = await seasonChainFindings();
  console.log('');
  if (bulgular.length === 0) {
    console.log('✅ ZİNCİR TAM — aktif sezon · zincirli ardıl · premium yolu satılabilir.');
    console.log('   ⚠ Bu YEREL veritabanıdır. "Apple gerçekten satabiliyor mu" ayrı');
    console.log('     sorudur: `asc-catalog-reconcile.ts`.');
    await prisma.$disconnect();
    return;
  }
  console.log(`🔴 ${bulgular.length} BULGU:\n`);
  for (const b of bulgular) {
    console.log(`  ▸ ${b.baslik}`);
    console.log(`    kanıt   : ${b.kanit}`);
    if (b.duzeltme) console.log(`    düzeltme: ${b.duzeltme}`);
    console.log('');
  }
  await prisma.$disconnect();
  process.exit(1);
}

main().catch(async e => {
  console.error('🔴', e?.message ?? e);
  await prisma.$disconnect().catch(() => undefined);
  process.exit(1);
});
