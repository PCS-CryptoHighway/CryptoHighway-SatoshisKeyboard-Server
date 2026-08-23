/**
 * SEZON 2 PREMIUM PASS'İNİ BAĞLA — kataloğun tekrarlanan gelir hattı.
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
 * ═══ NEDEN VAR (sessiz bir sıfırın anatomisi) ════════════════════════════
 * Sezon 1 boyunca **0 premium satıldı**. Bu bir talep sinyali DEĞİLDİ:
 * ürün ASC'de yoktu, `premiumPurchasable` false dönüyordu, CTA hiçbir yere
 * çıkmıyordu. Kapalı dükkânın önünden geçen sayısını müşteri sanmak olurdu.
 *
 * Sezon 2 aynı yola giriyordu: sezon `SCHEDULED` (19 Ağustos'ta başlıyor,
 * Sezon 1'in bitişine saniyesi saniyesine bağlı) ve `premiumPackKey` alanı
 * `season_3__premium_pass` diyor — ama o anahtara karşılık gelen
 * **PackDefinition YOKTU**. Yani 19 Ağustos'ta sezon açılacak, şerit
 * görünecek, satın alma yolu yine kapalı olacaktı ve o sıfır yine
 * "kimse istemedi" diye okunacaktı.
 *
 * ═══ NEDEN `active: false` DOĞUYOR ═══════════════════════════════════════
 * Vitrin kalkanı (`storefront-guard`) haklı olarak şunu ister: bir pack
 * aktifse ASC ürünü SATILABİLİR durumda olmalı. `com.cryptohighway.pack.
 * hpremium.s3` bu turda YARATILDI (fiyatı kardeşi S1'den kopyalandı,
 * görseli yüklendi) ama Apple'ın durum makinesi yeni üründe gecikiyor ve
 * hâlâ MISSING_METADATA gösteriyor.
 *
 * Pack'i şimdi aktif etmek ÖLÜ BUTON üretirdi — tam da bu oturumda
 * kapattığımız sınıf. Bu yüzden kayıt `active: false` doğar ve aktivasyon
 * `activate-t0-packs.ts`e devredilir: o script kalkanı yeniden koşturur,
 * yani ASC hazır değilse ihlali GÖRÜR.
 *
 * Sıra: ASC READY_TO_SUBMIT → `ALLOW_ACTIVATE=1 activate-t0-packs.ts` → 0 ihlal.
 *
 * KULLANIM:
 *   npx tsx scripts/bind-season-3-premium.ts             # DRY RUN
 *   ALLOW_WRITE=1 npx tsx scripts/bind-season-3-premium.ts
 */

import prisma from '../src/core/config/db';

const SEASON_CODE = 'season_3';
const PACK_KEY = 'season_3__premium_pass';
const APPLE_ID = 'com.cryptohighway.pack.hpremium.s3';

async function main() {
  const write = process.env.ALLOW_WRITE === '1';
  console.log(write ? '== YAZMA ==' : '== DRY RUN (ALLOW_WRITE=1 ile gerçek) ==\n');

  const season = await prisma.seasonDefinition.findUnique({ where: { code: SEASON_CODE } });
  if (!season) {
    console.error(`🔴 ${SEASON_CODE} bulunamadı — önce seed-season-2.ts koşmalı.`);
    process.exit(1);
  }
  console.log(`SEZON : ${season.code} · ${season.status} · ${season.startsAt.toISOString()}`);
  console.log(`        premiumPackKey = ${season.premiumPackKey}`);

  if (season.premiumPackKey !== PACK_KEY) {
    console.error(
      `🔴 Sezonun premiumPackKey'i beklenenden farklı (${season.premiumPackKey}). ` +
        `Elle incelenmeli — yanlış anahtara pack bağlamak sessiz bir teslimat hatası üretir.`,
    );
    process.exit(1);
  }

  const existing = await prisma.packDefinition.findUnique({ where: { key: PACK_KEY } });
  if (existing) {
    console.log(`\nPACK  : ZATEN VAR (active=${existing.active}, sku=${existing.appleProductId})`);
    console.log('Değişiklik yok (idempotent).');
    return;
  }

  console.log(`\nPACK  : YOK → yaratılacak`);
  console.log(`        key=${PACK_KEY} sku=${APPLE_ID} price=$4.99 active=FALSE`);
  console.log('        (aktivasyon activate-t0-packs.ts\'e bırakılır — kalkan ASC durumunu denetler)');

  if (!write) {
    console.log('\nDRY RUN bitti. Yazmak için: ALLOW_WRITE=1 npx tsx scripts/bind-season-3-premium.ts');
    return;
  }

  const pk = await prisma.packDefinition.create({
    data: {
      key: PACK_KEY,
      appleProductId: APPLE_ID,
      googleProductId: 'hpremium_s3_android_placeholder',
      name: 'Highway Pass — Premium (Season 3)',
      description: 'Unlocks the premium reward track for Season 3',
      gold: 0,
      itemsJson: [],
      priceUsd: 4.99,
      // 🔴 BİLEREK FALSE — gerekçe başlıkta. Aktif etmek, ASC ürünü hazır
      // olmadan bir satın alma butonu canlandırmak olurdu.
      active: false,
    },
  });
  console.log(`\n✅ YARATILDI: ${pk.key} · active=${pk.active} · ${pk.appleProductId}`);
  console.log('\nSONRAKİ ADIM (ASC ürünü READY_TO_SUBMIT olunca):');
  console.log('  ALLOW_ACTIVATE=1 npx tsx scripts/activate-t0-packs.ts');
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
