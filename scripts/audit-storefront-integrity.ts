/**
 * VİTRİN BÜTÜNLÜĞÜ — "kullanıcı yanlış bir şey satın alabilir mi?"
 *
 *   npx tsx scripts/audit-storefront-integrity.ts          # kuru çalıştırma
 *   npx tsx scripts/audit-storefront-integrity.ts --apply  # ihlalleri gizler
 *
 * T0-4 — ÇEKİRDEK TAŞINDI: denetim mantığı artık
 * src/features/purchase/storefront-guard.ts `runStorefrontAudit`'te yaşar
 * (boot + 15dk cron + D1 kapıları AYNI fonksiyonu kullanır — kopya kör
 * nokta üretir). Bu script ince kabuktur: --apply YALNIZ burada durur,
 * boot'ta ASLA (canlı veri yazımı kullanıcının kararıdır).
 */

import prisma from '../src/core/config/db';
import { runStorefrontAudit } from '../src/features/purchase/storefront-guard';

const APPLY = process.argv.includes('--apply');

async function main() {
  console.log(`\nVİTRİN BÜTÜNLÜĞÜ DENETİMİ${APPLY ? '' : ' — KURU ÇALIŞTIRMA'}\n`);

  const { violations } = await runStorefrontAudit();

  const wrongSale = violations.filter(v => v.kind === 'YANLIŞ_SATIŞ');
  const deadButton = violations.filter(v => v.kind === 'ÖLÜ_BUTON');
  const undeliverable = violations.filter(v => v.kind === 'TESLİM_EDİLEMEZ');

  console.log(`YANLIŞ SATIŞ (${wrongSale.length}) — gösterilenle satılan farklı:`);
  for (const v of wrongSale) console.log(`  ✗ [${v.surface}] ${v.id}: ${v.detail}`);
  if (!wrongSale.length) console.log('  (yok)');

  console.log(`\nÖLÜ BUTON (${deadButton.length}) — satın alınamayan gösteriliyor:`);
  for (const v of deadButton) console.log(`  · [${v.surface}] ${v.id}: ${v.detail}`);
  if (!deadButton.length) console.log('  (yok)');

  console.log(`\nTESLİM EDİLEMEZ (${undeliverable.length}) — ödeme SONRASI patlar:`);
  for (const v of undeliverable) console.log(`  ✗ [${v.surface}] ${v.id}: ${v.detail}`);
  if (!undeliverable.length) console.log('  (yok)');

  if (violations.length === 0) {
    console.log('\n✓ VİTRİN TEMİZ.\n');
    await prisma.$disconnect();
    return;
  }

  if (!APPLY) {
    console.log('\nhiçbir şey değiştirilmedi. Gizlemek için: --apply');
    console.log('(yalnız GÖRÜNÜRLÜK kapanır; hak, geçmiş ve grant etkilenmez)\n');
    await prisma.$disconnect();
    process.exit(1); // CI/cron bunu yakalayabilsin
  }

  // Uygula — caravan penceresini kapat, paketi pasife al.
  // subscriptionPlan / offerTemplate / season / tierGrant elle karar ister.
  let hidden = 0;
  for (const v of violations) {
    if (v.surface === 'caravanItem') {
      await prisma.caravanItem.update({ where: { id: v.id }, data: { endsAt: new Date() } });
      hidden++;
    } else if (v.surface === 'packDefinition') {
      await prisma.packDefinition.update({ where: { key: v.id }, data: { active: false } });
      hidden++;
    }
  }
  console.log(`\n✓ gizlenen yüzey: ${hidden}`);
  console.log('Geri almak: ürünü/eşlemeyi düzelt, sonra pencereyi veya active bayrağını aç.\n');
  await prisma.$disconnect();
}

main().catch(async error => {
  console.error('HATA:', (error as Error).message);
  await prisma.$disconnect();
  process.exit(1);
});
