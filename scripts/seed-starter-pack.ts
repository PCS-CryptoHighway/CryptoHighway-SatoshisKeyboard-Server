/**
 * MONEY IN — starter_099 "foot-in-the-door" paketi seed'i (KARANLIK doğar).
 *
 *   npx tsx scripts/seed-starter-pack.ts
 *
 * $0.99 ilk-adım basamağı: founder ($4.99) kartının ikincil seçeneği.
 * AYRI tek-seferlik pack — Basic aboneliği KULLANILMAZ (farklı yaşam
 * döngüsü/iade/hak semantiği). appleProductId com.cryptohighway.pack.starter099
 * — mevcut com.cryptohighway.pack.starter ($4.99 Starter Pack) ile ÇAKIŞMAZ.
 * ASC'de ürünün oluşturulması KULLANICI görevi; o zamana dek active:false.
 *
 * İçerik founder'ın $/Gold oranının ALTINDA tutulur (ekonomiye zararsız,
 * founder'ı yamyamlaştırmaz): 500 Gold + 1 Boost Scroll.
 * NOT: update:{} — rerun mevcut satırı OVERWRITE ETMEZ (bilinçli).
 */

import prisma from '../src/core/config/db';

async function main() {
  const pack = await prisma.packDefinition.upsert({
    where: { key: 'starter_099' },
    update: {},
    create: {
      key: 'starter_099',
      appleProductId: 'com.cryptohighway.pack.starter099',
      googleProductId: 'com.cryptohighway.pack.starter099',
      name: 'First Step Pack',
      description: 'Your first step on the highway — a small boost to begin the climb.',
      gold: 500,
      itemsJson: [{ itemCode: 'REFINEMENT_BOOST_SCROLL', quantity: 1, level: 0 }],
      priceUsd: 0.99,
      active: false, // dark — açılış ayrı karar
      founderWindowHours: null, // pencereye bağlı değil
    },
  });
  console.log(
    `Seed tamam: ${pack.key} (${pack.appleProductId}) — $${pack.priceUsd}, active:${pack.active}`,
  );
}

main()
  .catch(e => {
    console.error('SEED HATASI:', e.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    process.exit();
  });
