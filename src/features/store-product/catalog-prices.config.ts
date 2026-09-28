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
  // ── 🔴 2026-08-17: SINIF SESSİZCE YENİDEN AÇILMIŞTI, prod ölçümüyle bulundu.
  //
  // Bu üç ürün prod'da AKTİF ve fiyatları DOĞRU — ama haritada YOKTU. Doğru
  // olmalarının sebebi bu dosya değil, elle/API yolu (`asc-create-iap.ts` +
  // `activate-t0-packs.ts`). Yani "TEK GERÇEK KAYNAK" iddiası üç SKU için
  // GERÇEK DEĞİLDİ ve ikisi **Highway Pass** — kataloğun tek TEKRARLAYAN
  // gelir hattı; üçüncüsü $0,99'luk giriş paketi (foot-in-the-door).
  //
  // Somut zarar: seeder de backfill script'i de YALNIZ bu haritayı geziyor →
  // bugün kurulacak yeni bir ortam bu üçünü dosyanın öldürmek için yazıldığı
  // hatayla doğuruyordu (`defaultPrice 0` · `P1X` · `status ACTIVE`), ve
  // `backfill-store-prices.ts` onları HİÇ düzeltmiyordu.
  //
  'com.cryptohighway.pack.starter099': 0.99,
  'com.cryptohighway.pack.hpremium.s1': 4.99,
  'com.cryptohighway.pack.hpremium.s2': 4.99,

  // ── 🔴 AYNI KUSUR ÜÇÜNCÜ SEZONDA TEKRARLADI (2026-08-23).
  //
  // Yukarıdaki blok s1/s2'nin haritada olmayışını bir DERS olarak yazıyor.
  // Sezon 3 ürünü yaratılırken o ders UYGULANMADI: `asc-create-iap.ts` ASC
  // tarafını açtı, `season-3` tohumu paketi kurdu, ve ürün **fiyatsız**
  // kaldı — kalkanın `FİYATSIZ — Apple satabiliyor ... ama haritada YOK`
  // satırı bunu yakaladı.
  //
  // Bunun sessiz bedeli: `catalogUsdPrice` null döner → satış geliri
  // **0 USD** olarak ölçülür. Yani ürün satılır, para gelir, ve ARPPU
  // hattı bunu görmez.
  //
  // 🔬 VE TEŞHİSİMİ DÜZELTİYORUM (aynı tur, mutasyonla ölçüldü).
  // İlk yazımda "ders yalnız yorumda yaşıyordu, koşan bir kapı yoktu"
  // demiştim. **YANLIŞ.** Kapı VARDI ve DOĞRUYDU:
  // `tests/store-product/catalog-prices-coverage.test.ts` → *"seed edilen
  // HER ürün tek gerçek kaynakta YAZILI"*. Bu satır haritadan çıkarılınca
  // tam o test kırılıyor (mutasyon koşuldu, 1 failed / 6 passed).
  //
  // Yani kusur aracın değil YÖNTEMİN: Sezon 3 tohumunu `storeproduct.seed
  // .json`a eklediğim turda haritayı güncellemedim **ve süiti koşmadım**.
  // Kapı, koşturulmayan kapıdır — var olması yetmez.
  // *Aracın sessiz kalması, arıza olmadığı anlamına gelmez; sorulmadığı
  // anlamına gelir* ([[feedback-vakum-basari]] ile aynı aile).
  //
  // ⇒ Kalıcı ders: yeni bir `hpremium.sN` tohumlanırken bu harita AYNI
  //   commit'te güncellenir ve süit koşulur. Kalkan (`asc-catalog-
  //   reconcile.ts`) ikinci savunma hattıdır — birinciyi o gün ben atladım.
  'com.cryptohighway.pack.hpremium.s3': 4.99,

  // ── 🔴 KENDİ SINIRIMI DÜZELTİYORUM (2026-08-17, aynı gün).
  //
  // Yukarıdaki blok ilk yazımında şöyle diyordu: "`pack.founder` BİLEREK
  // DIŞARIDA — StoreProduct kaydı yok, fiyatı `PackDefinition.priceUsd`
  // üzerinden çözülür." Gerekçe FİYAT için doğruydu ama SATILABİLİRLİK için
  // YANLIŞTI ve ölçümle yakalandı:
  //
  //   `storefront-guard` C1.2 → `packDefinition.findMany({ active: true })`
  //   ve her aktif paket için `productByAppleId.has(...)` ŞART KOŞUYOR.
  //   Yani `genesis_founder` (4,99 $ · 5.000 Gold + FIRE_MASTER + 5 scroll ·
  //   72 saatlik dürüst pencere) `active=true` yapıldığı ANDA kalkan onu
  //   ÖLÜ_BUTON ilan edip bloklardı — çünkü StoreProduct satırı YOK.
  //
  // Sonuç: paket "karanlık" değil, YAPISAL OLARAK AKTİVE EDİLEMEZ durumdaydı
  // ve bunu hiçbir kalem ölçmemişti. Kayıtlı engeli (ad çarpışması) ise
  // çözülmüş (CTA "CLAIM GENESIS"). Fiyat haritaya girdi; seed satırı
  // BİLEREK `status: INACTIVE` doğar — karanlığı AÇILIŞ KARARI belirler,
  // eksik altyapı değil.
  'com.cryptohighway.pack.founder': 4.99,

  // ── M2 · H2O kademeleri (2026-09-28, `DERSLER.md` KARAR 20).
  //
  // Fiyatlar Gold merdiveninin AYNI üç basamağı; miktar (`topup.seed.json`)
  // o basamaktaki Gold'un dörtte biri: 250 · 1.875 · 6.250 H2O. Dört, SK'nin
  // kendi takas oranı — Scroll Pack 120 Gold ya da 30 H2O (`sk-klavye/
  // packs.rules.ts`). Böylece aynı sekmede yan yana duran iki bölümden biri
  // ötekinin tuzağı olmaz ve kur her basamakta yükselir (ölü basamak yok).
  // Seed satırları yine `status: INACTIVE` doğar (Genesis emsali): ürün ASC'de
  // açılıp `SK_IAP_H2O_ENABLED` açılana dek satılmaz.
  'com.cryptohighway.h2o_tier_1': 0.99,
  'com.cryptohighway.h2o_tier_2': 4.99,
  'com.cryptohighway.h2o_tier_3': 9.99,
};

/**
 * FİYATI READER'DA OLAN SKU'LAR (M2 · S2-e, 2026-09-28; `M2-MIMARI-NOTU.md`
 * §3.5 · §9 D9).
 *
 * Fiyatı henüz kararlaşmamış bir SKU kodda doğacaksa buraya girer; haritaya
 * yer tutucu bir sayı yazmak, bu dosyanın öldürmek için yazıldığı sınıfın
 * ikizi olurdu (uydurma fiyatla doğan ürün). Buradaki SKU `catalogUsdPrice`
 * `null` döner → `seedStatusFor` `INACTIVE` → satılamaz, gelir hesabına girmez.
 *
 * Kapsam nöbeti (`tests/store-product/catalog-prices-coverage.test.ts`) bu
 * kümeyi haritanın açık bir istisnası sayar: seed'de satırı olup fiyatı ne
 * haritada ne burada olan SKU yine kırmızıdır. Fiyat gelince SKU buradan
 * ÇIKAR, haritaya GİRER — ikisinde birden olamaz.
 *
 * BUGÜN BOŞ: üç H2O kademesi KARAR 20 ile haritaya geçti.
 */
export const FIYATI_READERDA_SKULAR: ReadonlySet<string> = new Set<string>([]);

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
