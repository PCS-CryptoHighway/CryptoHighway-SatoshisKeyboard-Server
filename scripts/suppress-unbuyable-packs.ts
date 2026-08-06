/**
 * SATIN ALINAMAYAN PAKETLERİ SUSTUR.
 *
 *   npx tsx scripts/suppress-unbuyable-packs.ts          # kuru çalıştırma
 *   npx tsx scripts/suppress-unbuyable-packs.ts --apply
 *
 * ────────────────────────────────────────────────────────────────────────────
 * KURAL: ÖLÜ BUTON, GİZLİ TEKLİFTEN KÖTÜDÜR.
 *
 * `active: true` olup Apple ürünü bulunmayan bir paket, gösterildiği her yerde
 * kullanıcıya yalan söyler: fiyatı görür, dokunur, hiçbir şey olmaz. Aynı paketi
 * gizlemek ise yalnız bir özelliği beklemeye alır ve tek komutla geri döner.
 * Bu yüzden hiza bozulduğunda varsayılan davranış SUSTURMAKTIR.
 *
 * Bu script kalıcı bir bakım aracıdır, tek seferlik müdahale değil: App Store
 * Connect'te ürün oluşturulduğu an paket tekrar `active: true` yapılabilir ve
 * script bir daha ona dokunmaz.
 *
 * NOT: Bu script yalnız GÖRÜNÜRLÜĞÜ kapatır. Hiçbir kullanıcı hakkı, satın
 * alma geçmişi ya da grant'i etkilenmez.
 */

import prisma from '../src/core/config/db';

const APPLY = process.argv.includes('--apply');

async function main() {
  console.log(`\nSATIN ALINAMAYAN PAKET TARAMASI${APPLY ? '' : ' — KURU ÇALIŞTIRMA'}\n`);

  const packs = await prisma.packDefinition.findMany({
    select: { key: true, appleProductId: true, active: true, priceUsd: true },
    orderBy: { key: 'asc' },
  });
  const products = await prisma.storeProduct.findMany({ select: { appleProductId: true } });
  const sellable = new Set(products.map(p => p.appleProductId));

  const unbuyableActive = packs.filter(p => p.active && !sellable.has(p.appleProductId));
  const healthy = packs.filter(p => p.active && sellable.has(p.appleProductId));

  console.log('SAĞLAM (aktif + ürünü var):');
  for (const p of healthy) console.log(`  ✓ ${p.key.padEnd(30)} → ${p.appleProductId}`);
  if (healthy.length === 0) console.log('  (yok)');

  console.log('\nSUSTURULACAK (aktif ama ürünü YOK):');
  for (const p of unbuyableActive) {
    console.log(`  ✗ ${p.key.padEnd(30)} → ${p.appleProductId} ($${p.priceUsd})`);
  }
  if (unbuyableActive.length === 0) {
    console.log('  (yok — katalog hizalı)');
    await prisma.$disconnect();
    return;
  }

  if (!APPLY) {
    console.log('\nhiçbir şey değiştirilmedi. Uygulamak için: --apply');
    console.log('Geri almak: App Store Connect’te ürünü oluştur, sonra paketi active=true yap.\n');
    await prisma.$disconnect();
    return;
  }

  const result = await prisma.packDefinition.updateMany({
    where: { key: { in: unbuyableActive.map(p => p.key) } },
    data: { active: false },
  });
  console.log(`\n✓ susturulan paket: ${result.count}`);
  console.log('Geri almak: ürünü App Store Connect’te oluştur → paketi active=true yap.\n');
  await prisma.$disconnect();
}

main().catch(async error => {
  console.error('HATA:', (error as Error).message);
  await prisma.$disconnect();
  process.exit(1);
});
