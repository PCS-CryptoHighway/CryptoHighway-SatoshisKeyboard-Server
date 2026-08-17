/**
 * MONEY IN — starter_099 "foot-in-the-door" paketi seed'i (KARANLIK doğar).
 *
 * 🔒 KANONİK KAYNAK ARTIK BU DOSYA DEĞİL (2026-08-17).
 * Paket katalogunun doğum yeri `src/seed/packdefinition.seed.json` +
 * `src/seed/start.ts · seedPackDefinitions()` oldu — yani `npm run seed`.
 * Sebep: bu script (ve üç kardeşi) HİÇBİR npm script'ine bağlı değildi, bu
 * yüzden taze bir ortamda paket katalogu BOŞ doğuyordu ve boş katalog kalkana
 * "temiz" görünüyordu. T0-7 sınıfının gelir hattındaki ikizi; Sezon 1'in
 * sessiz sıfırı da tam bu mekanizmaydı.
 * SİLİNMEDİ ([[feedback-transform-dont-delete]]): operasyonel tek-atış koşum
 * için ve GEREKÇESİ İÇİN durur. Değer değiştirilecekse ÖNCE tohum düzeltilir,
 * yoksa iki doğum noktası ayrışır.
 * Nöbet: `tests/store-product/packdefinition-seed-coverage.test.ts`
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
