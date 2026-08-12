/**
 * KATALOG FİYATLARI — TEK GERÇEK KAYNAK (2026-08-12).
 *
 * NEDEN VAR (yaşanmış hata, prod'da bulundu):
 * `storeproduct.seed.json` içinde ne `status` ne `defaultPrice` alanı vardı;
 * seeder ikisini de varsayılana düşürüyordu → `status: 'ACTIVE'`,
 * `defaultPrice: 0`, `defaultPriceCurrency: 'P1X'`. Yani her yeni ortam,
 * **fiyatı sıfır olan AKTİF ürünlerle** doğuyordu. Fiyatlar ancak ayrıca
 * `scripts/backfill-store-prices.ts` koşulursa doğru oluyordu.
 *
 * Bu iki-adımlılığın prod'daki maliyeti ölçüldü: `com.cryptohighway.starter_pack`
 * bugün hâlâ ACTIVE · NON_CONSUMABLE · **defaultPrice 0 · P1X** olarak duruyor
 * ve `com.cryptohighway.pack.starter` ($4.99) ile aynı adı ("Starter Pack")
 * taşıyor. Kalkan onu yakalamıyordu (tip ve status "doğru" görünüyor), ama
 * `segment.service.ts`'in ömür-boyu harcama hesabı onu **0 USD** sayıyordu —
 * yani gelir tahminini sessizce aşağı çekiyordu.
 *
 * ÇÖZÜM: fiyat artık kataloğun kendisiyle birlikte doğar. Seeder de backfill
 * script'i de BU dosyayı okur; ikisinin ayrışması yapısal olarak imkânsız.
 *
 * KURAL (`priceTier` TUZAĞI): dahili `priceTier` etiketi USD'ye EŞLENEMEZ —
 * `sub.premium` = `tier_2` ama $1.99, `gold_tier2` = `tier_2` ama $4.99.
 * Tek geçerli anahtar ürün kimliğidir. Bu yüzden harita `appleProductId`
 * üzerinden kurulur ve `priceTier` fiyat kaynağı olarak ASLA kullanılmaz.
 *
 * Kaynak: `docs/asc-product-metadata.md` (App Store Connect gerçek fiyatları).
 * Bir fiyat burada değişirse ASC'de de değişmek zorundadır — ürünün ADI
 * miktarı taşıyorsa (Gold paketleri) mağaza metni de aynı turda hizalanır.
 */
export const USD_BY_APPLE_PRODUCT_ID: Record<string, number> = {
  'com.cryptohighway.gold_tier_1': 0.99,
  'com.cryptohighway.gold_tier2': 4.99,
  'com.cryptohighway.gold_tier3': 9.99,
  'com.cryptohighway.sub.basic': 0.99,
  'com.cryptohighway.sub.premium': 1.99,
  'com.cryptohighway.sub.pro': 8.99,
  'com.cryptohighway.sub.ultimate': 44.99,
  'com.cryptohighway.pack.starter': 4.99,
};

/**
 * Bir SKU'nun katalog USD fiyatı — bilinmiyorsa `null`.
 *
 * DÜRÜSTLÜK KURALI: bilinmeyen fiyat için 0 DÖNMEZ. Sıfır, "bedava" demektir
 * ve bir gelir hesabında sessizce yanlış cevap üretir; `null` "bilmiyorum"
 * der ve çağıranı karar vermeye zorlar.
 */
export const catalogUsdPrice = (appleProductId: string): number | null =>
  USD_BY_APPLE_PRODUCT_ID[appleProductId] ?? null;

/**
 * SATILABİLİRLİK ÖN KOŞULU — fiyatı olmayan ürün AKTİF doğamaz.
 *
 * Seeder bu kapıyı kullanır: katalogda USD fiyatı olmayan bir SKU `INACTIVE`
 * olarak yaratılır. Sonuç: "fiyatı 0 olan aktif ürün" durumu bir daha
 * kendiliğinden doğamaz — ne yeni ortamda, ne seed'e yeni satır eklendiğinde.
 */
export const seedStatusFor = (appleProductId: string): 'ACTIVE' | 'INACTIVE' =>
  catalogUsdPrice(appleProductId) === null ? 'INACTIVE' : 'ACTIVE';
