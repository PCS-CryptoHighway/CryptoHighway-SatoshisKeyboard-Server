/**
 * Genesis Founder pack tanımı (FAZ-1). İçerik PROVİZYONEL — lansmandan önce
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
 * ürün kararıyla ayarlanır (data-driven: DB'den güncellenebilir, deploy yok).
 * Çift karanlık: pack.active=false + OFFERS_ENABLED=false.
 *   npx tsx scripts/seed-founder-pack.ts
 */
import prisma from '../src/core/config/db';

prisma.packDefinition
  .upsert({
    where: { key: 'genesis_founder' },
    update: {},
    create: {
      key: 'genesis_founder',
      appleProductId: 'com.cryptohighway.pack.founder',
      googleProductId: 'com.cryptohighway.pack.founder',
      name: 'Genesis Pack',
      description: 'One-time genesis bundle for the first travelers of the Highway.',
      gold: 5000,
      itemsJson: [
        { itemCode: 'FIRE_MASTER', quantity: 1, level: 0 },
        { itemCode: 'REFINEMENT_BOOST_SCROLL', quantity: 5, level: 0 },
      ],
      priceUsd: 4.99,
      active: false,
      founderWindowHours: 72,
    },
  })
  .then(async pack => {
    console.log(`Founder pack hazır: ${pack.key} (active=${pack.active})`);
    await prisma.$disconnect();
    process.exit(0);
  })
  .catch(async e => {
    console.error('HATA:', e);
    await prisma.$disconnect();
    process.exit(1);
  });
