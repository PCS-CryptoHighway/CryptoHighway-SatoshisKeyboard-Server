/**
 * VENDOR (Hazine) LİKİDİTESİ — TEK KAYNAK.
 *
 * ═══ KUSUR NEYDİ ═════════════════════════════════════════════════════════
 * `VENDOR_ID`, `GOLD_PRICES` ve `DEPTH` yalnızca `scripts/seed-vendor-liquidity.ts`
 * içinde, ELLE ÇALIŞTIRILAN bir betiğin gövdesinde yaşıyordu. Betiğin kendi
 * başlığı da bunu itiraf ediyordu: *"tükendiğinde script yeniden çalıştırılır"*.
 * Yani vitrinin stok tanımı, vitrini besleyecek olan sürecin ULAŞAMADIĞI bir
 * yerdeydi. Yeniden-stok işi bu sabitleri kopyalasaydı iki defter doğardı ve
 * biri değişince öteki SESSİZCE ayrışırdı — fiyat haritası betikte güncellenir,
 * cron eski fiyattan satmaya devam ederdi. Kimse fark etmezdi: iki taraf da
 * "çalışıyor" görünür.
 *
 * ÇÖZÜM: sabitler betikten SÖKÜLDÜ; hem tohum betiği hem `vendor-restock.job`
 * BU dosyadan import eder. Kapı (tests/jobs/vendor-restock.test.ts) kopyayı
 * çalışma zamanında yakalar: config nesnesi test içinde değiştirilir ve işin
 * ürettiği defterin DEĞİŞMESİ beklenir. Kendi kopyasını tutan bir taraf
 * o iddiada kırmızı olur.
 *
 * ═══ EKONOMİ KİLİDİ (dokunulmaz) ═════════════════════════════════════════
 *  · Vendor YALNIZ SATAR. BUY emri ASLA. Para basma riski sıfır; oyuncunun
 *    ödediği Gold dolaşımdan çıkar (deflasyonist).
 *  · P1X-kote pair'ler ATLANIR. Vendor'un P1X karşılığı Gold satması IAP Gold
 *    paketlerini baltalar (MONEY IN).
 */

/** Sistem vendor hesabı — `caravan_trader`. Emirlerin sahibi budur. */
export const VENDOR_ID = 'system_caravan_trader';
export const VENDOR_USERNAME = 'caravan_trader';
export const VENDOR_EMAIL = 'caravan@cryptohighway.internal';

/**
 * Item başına Gold referans fiyatı (kademe 1). Kaynak: bootstrap-market
 * referansları (FireMaster 35) + tier mantığı (Omegatsu geç-oyun ustası).
 *
 * ⚠ BU HARİTA VİTRİNİN TAMAMI DEĞİLDİR. Doktrin hatları (BUSHIDO_*, TEMPEST_*,
 * TETSU_*) fiyatlarını kendi seed betiklerinde taşır ve BURADA YOKTUR. Bu
 * yüzden yeniden-stok işi fiyatı yalnız buradan okumaz; haritada olmayan pair
 * için vendor'un KENDİ son ilanından türetir (bkz. `vendor-restock.job.ts`).
 * Aksi hâlde iş, tam da korumak için yazıldığı doktrin vitrinini atlardı.
 */
export const GOLD_PRICES: Record<string, number> = {
  // LFA ustaları (çekirdek ilerleme ekipmanı)
  FIRE_MASTER: 35,
  REFINE_MASTER: 40,
  ATACK_MASTER: 45,
  APS_MASTER: 55,
  OMEGATSU_MASTER: 90,
  // Crypto ekipmanı
  KEYBOARD: 30,
  // Aksesuarlar
  MOMENTUM_LENS: 50,
  PRISM_REFRACTOR: 50,
  CRITICAL_OVERDRIVE: 60,
  // Tüketilebilir scroll'lar
  REFINEMENT_BOOST_SCROLL: 15,
  REFINEMENT_COPY_SCROLL: 20,
  // Koleksiyon silahları (ITM_*)
  ITM_001: 25, // Chaos Blade
  ITM_002: 8, // Maymun Kılıcı
  ITM_003: 6,
  ITM_004: 12,
  ITM_005: 15,
  ITM_006: 6,
  ITM_007: 18,
  ITM_008: 10,
  ITM_009: 12,
  ITM_010: 10,
  ITM_011: 20,
  ITM_013: 14,
  ITM_015: 14,
};

/** Defter derinliği: [adet, fiyat çarpanı] — taban fiyattan yukarı kademeli. */
export const DEPTH: Array<[number, number]> = [
  [3, 1.0],
  [4, 1.06],
  [5, 1.15],
];

/** Bir vitrin kademesi: kaç adet, hangi fiyattan. */
export type Kademe = { adet: number; fiyat: number };

/**
 * Kademe fiyatı — TEK FORMÜL.
 *
 * Betik ve iş bu hesabı ayrı ayrı yazsaydı, `Math.ceil` ile `Math.round`
 * arasındaki bir fark yeniden-stokta fiyatı sessizce kaydırırdı: tohum 38,
 * cron 37 der; defterde iki farklı kademe birikir ve kimse nedenini bulamaz.
 */
export const kademeFiyati = (taban: number, carpan: number): number =>
  Math.max(1, Math.ceil(taban * carpan));

/**
 * `itemCode` için hedef vitrin merdiveni — haritada yoksa `null`.
 *
 * `null` "hata" değildir: fiyatı bu haritada olmayan bir pair vardır (doktrin
 * hatları). Çağıran onu ATLAMAZ, başka kaynağa döner. Burada uydurma fiyat
 * ÜRETİLMEZ — fiyat bir ekonomi kararıdır, varsayılanı olamaz.
 */
export function hedefKademeler(itemCode: string): Kademe[] | null {
  const taban = GOLD_PRICES[itemCode];
  if (!taban) return null;
  return DEPTH.map(([adet, carpan]) => ({ adet, fiyat: kademeFiyati(taban, carpan) }));
}

/** Merdivenin toplam adedi — hedef stok. */
export const toplamAdet = (kademeler: Kademe[]): number =>
  kademeler.reduce((toplam, k) => toplam + k.adet, 0);
