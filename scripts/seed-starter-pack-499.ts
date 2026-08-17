/**
 * STARTER PACK ($4.99) — SATILAN ÜRÜNÜN KARŞILIĞINI YARAT.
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
 *   npx tsx scripts/seed-starter-pack-499.ts          # kuru çalıştırma
 *   npx tsx scripts/seed-starter-pack-499.ts --apply  # yazar
 *
 * ────────────────────────────────────────────────────────────────────────────
 * NEDEN VAR (canlı hata, 2026-08-07): "Pack not found or inactive"
 *
 * Paket kataloğu ile satılabilir ürünler BİRBİRİNDEN BAĞIMSIZ kurulmuş ve hiç
 * bağlanmamış:
 *
 *   SATILABİLİR (App Store'da kayıtlı)      PACK TANIMI
 *     com.cryptohighway.pack.starter $4.99    YOK   ← iOS bunu satıyor
 *
 *   PACK TANIMI VAR                          ÜRÜNÜ
 *     starter_099 → ...pack.starter099        YOK   ← asla satılamaz
 *
 * Yani iOS `pack.starter` satıyor, backend `pack.starter099` tanımlıyor.
 * Apple satın almayı KABUL ETTİĞİ için (kullanıcı StoreKit'i geçip sunucuya
 * ulaştı) gerçek ve kayıtlı ürünün `pack.starter` olduğu KANITLI.
 *
 * NEDEN `starter_099`'U REPOINT ETMİYORUZ: o tanım $0.99 / 500 gold / 1 item.
 * Satılan ürün $4.99. Repoint etmek, $4.99 ödeyen kullanıcıya $0.99'luk paket
 * vermek olurdu — sessiz bir eksik teslim. İçerik EKRANIN VAADİNDEN alınır,
 * uydurulmaz.
 *
 * ────────────────────────────────────────────────────────────────────────────
 * İÇERİK — PurchaseScreen.swift'teki Starter Pack kartından BİREBİR:
 *   "Chaos Blade (ITM_001) at +0"
 *   "3x Boost Scroll (+5% forge success)"
 *   "3x Copy Scroll (sacrifice replacement)"
 *   "Instant head start for Quantum Forge"   ← anlatı, item değil
 * Kart GOLD VAAT ETMİYOR → gold: 0. Ekranda yazmayan şey verilmez; ekranda
 * yazan her şey verilir.
 */

import prisma from '../src/core/config/db';

const APPLE_PRODUCT_ID = 'com.cryptohighway.pack.starter';
const GOOGLE_PRODUCT_ID = 'com.cryptohighway.pack.starter.google';
const KEY = 'starter_499';
const APPLY = process.argv.includes('--apply');

/** Ekranın vaadi — kaynak: PurchaseScreen.swift Starter Pack kartı. */
const CONTENT = {
  gold: 0,
  items: [
    { itemCode: 'ITM_001', quantity: 1, level: 0 },
    { itemCode: 'REFINEMENT_BOOST_SCROLL', quantity: 3, level: 0 },
    { itemCode: 'REFINEMENT_COPY_SCROLL', quantity: 3, level: 0 },
  ],
};

async function main() {
  console.log(`\nSTARTER PACK ($4.99)${APPLY ? '' : ' — KURU ÇALIŞTIRMA'}\n`);

  // 1. Ürün gerçekten satılabilir mi? Karşılığı olmayan bir tanım yaratmak,
  //    çözdüğümüz hatanın aynısını ters yönde üretirdi.
  const product = await prisma.storeProduct.findUnique({
    where: { appleProductId: APPLE_PRODUCT_ID },
  });
  if (!product) {
    console.log(`✗ DURDU: ${APPLE_PRODUCT_ID} StoreProduct'ta yok — satılamayan bir paket tanımı yaratılmaz.`);
    process.exit(1);
  }
  console.log(`✓ ürün mevcut: ${APPLE_PRODUCT_ID} · $${product.defaultPrice} · ${product.status}`);

  // 2. İçerikteki her item GERÇEKTEN var mı? Eksik item, satın alma anında
  //    "Item X not found" ile patlar — bugün ULTIMATE_MASTER'da tam bu yaşandı.
  const codes = CONTENT.items.map(i => i.itemCode);
  const found = await prisma.item.findMany({
    where: { itemCode: { in: codes } },
    select: { itemCode: true, status: true },
  });
  const missing = codes.filter(c => !found.some(f => f.itemCode === c));
  for (const f of found) console.log(`✓ item: ${f.itemCode} (${f.status})`);
  if (missing.length) {
    console.log(`✗ DURDU: eksik item → ${missing.join(', ')}`);
    process.exit(1);
  }

  const data = {
    key: KEY,
    name: 'Starter Pack',
    // ADIM-6 [47] (2026-08-14) — skill hükmü: "First forge provisions.
    // One-time." iOS kartıyla (purchase.starter.blurb) AYNI cümle — iki taraf
    // birlikte değişir. ⚠ Seed yeniden koşmaz: prod'daki mevcut satırın
    // description'ı ALLOW_WRITE'lı küçük bir script'le ayrıca güncellenmeli
    // (imleçte kayıtlı).
    description: 'First forge provisions. One-time.',
    appleProductId: APPLE_PRODUCT_ID,
    googleProductId: GOOGLE_PRODUCT_ID,
    gold: CONTENT.gold,
    itemsJson: CONTENT.items,
    priceUsd: Number(product.defaultPrice) || 4.99,
    active: true,
  };

  console.log('\nyazılacak paket tanımı:');
  console.log(JSON.stringify(data, null, 1));

  if (!APPLY) {
    console.log('\nhiçbir şey yazılmadı. Yazmak için: --apply\n');
    await prisma.$disconnect();
    return;
  }

  const pack = await prisma.packDefinition.upsert({
    where: { key: KEY },
    update: {
      appleProductId: APPLE_PRODUCT_ID,
      googleProductId: GOOGLE_PRODUCT_ID,
      gold: data.gold,
      itemsJson: data.itemsJson,
      priceUsd: data.priceUsd,
      active: true,
    },
    create: data,
  });
  console.log(`\n✓ hazır: ${pack.key} → ${pack.appleProductId} · active=${pack.active}\n`);
  await prisma.$disconnect();
}

main().catch(async error => {
  console.error('HATA:', (error as Error).message);
  await prisma.$disconnect();
  process.exit(1);
});
