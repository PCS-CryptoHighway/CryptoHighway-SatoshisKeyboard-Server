/**
 * İLAN EDİLEN COIN KAPSAMI — TEK KAYNAK (0.14 · TALEP-10 · 2026-09-07)
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Oyunun uyum metinleri (feragat, açılış sayfası, site, App Store açıklaması)
 * kapsamı SAYIYLA ilan ediyor:
 *   *"Cryptocurrency names and price data (such as BTC, ETH, SOL) …"*
 * Bu bir pazarlama cümlesi değil, bir UYUM İDDİASIDIR: inceleme açıkken
 * oyunun hangi varlıkları gösterdiğini söyler.
 *
 * ⚠ ÖLÇÜLDÜ (2026-09-07): kapsam kodda DÖRT ayrı yerde ELLE yazılıydı
 *   1. `binance.service.ts` WS adresi (btcusdt/ethusdt/solusdt — düz string)
 *   2. `binance.service.ts` SYMBOL_MAP
 *   3. `grid-feed.service.ts` SYMBOL_MAP (3 coin × 3 sonek)
 *   4. `grid-feed.service.ts` FALLBACK_PRICES
 * ...ve bunların birbiriyle ya da yukarıdaki İDDİA ile uyumunu ölçen hiçbir
 * şey yoktu. Elle yazılan liste sessizce genişler ya da daralır
 * ([[feedback_hatirlamak_mekanizma_degil]]).
 *
 * 🔴 VE BİR VERİ YOLU KAPISIZDI: `DailyMarketOffer.coin` — şemanın kendi
 * yorumu itiraf ediyordu: *"admin picks; backend doesn't validate enum"*.
 * Yönetim ucu HERHANGİ bir dizeyi kabul ediyordu ("DOGE" dahil) ve o satır
 * `/daily-challenge/today` ile HER OYUNCUYA gidiyordu. Yani kapsam bir KOD
 * değişikliği olmadan, tek bir satırla genişleyebilirdi — ve o an uyum
 * metinlerinin hepsi YALAN olurdu.
 *
 * (Ticaret yolu zaten kapılıydı: `getQuotedPrice` bilinmeyen sembolde
 * `throw` eder. Para yolu yapısal olarak korunuyordu; delik ilan yolundaydı.)
 *
 * ═══ BU DOSYA NE YAPAR ═══════════════════════════════════════════════════
 * Kapsamı bir kez söyler. Çalışma zamanında yönetim ucu buradan sorar;
 * nöbet (`tests/market/coin-kapsami.test.ts`) yukarıdaki dört listenin ve
 * uyum metinlerinin bununla AYNI şeyi söylediğini ölçer.
 *
 * ⚠ Buradaki listeyi büyütmek bir KOD değişikliği değil bir UYUM kararıdır:
 * dördüncü bir coin eklenirse feragat, açılış sayfası, site ve App Store
 * açıklaması AYNI turda güncellenmelidir — nöbet aksi hâlde kırmızı yanar.
 */

/**
 * İlan edilen coin kümesi. Sıra ANLAMLIDIR (metinlerde bu sırayla geçer).
 *
 * 2026-09-27 (plan §0.4 h.55, Reader "olur") — JUP kümeye girdi: SK
 * terminali JUP'u Binance `jupusdt@trade` akışından canlı gösterir. Feragat,
 * açılış sayfası ve site aynı turda güncellendi; App Store açıklaması Reader'da.
 *
 * 2026-09-28 (plan §0.3 Pro KARAR "ETH'de [ETH · PAXG]", M1-E E-S) — PAXG
 * kümeye girdi: Pro'nun ETH pilindeki PAXG bölmesi Binance `paxgusdt@trade`
 * akışından canlı. Feragat, açılış sayfası ve site aynı turda; App Store
 * açıklaması ve metnin onayı Reader'da (birleştirmede).
 */
export const ILAN_EDILEN_COINLER = ['BTC', 'ETH', 'SOL', 'JUP', 'PAXG'] as const;

export type IlanEdilenCoin = (typeof ILAN_EDILEN_COINLER)[number];

/**
 * Classic fiyat yolunun (`grid-feed` proxy fiyatı + FALLBACK_PRICES, görev
 * korpusu, günlük piyasa teklifi) tanıdığı coinler — ilan edilen kümenin ALT
 * kümesi. JUP buraya GİRMEZ: Classic yolu fiyat yokken yedek fiyata düşer ve
 * JUP için yedek fiyat yazmak uydurma sayı olurdu (FK6JTC1W: SK yolunda
 * `grid-feed` yasak). JUP yalnız canlı Binance tikiyle, SK terminalinde yaşar.
 */
export const CLASSIC_COINLER = ['BTC', 'ETH', 'SOL'] as const satisfies readonly IlanEdilenCoin[];

export type ClassicCoin = (typeof CLASSIC_COINLER)[number];

/**
 * PRO (ActiveMission) PİYASA LİSTESİ — Classic fiyat yolunun (`grid-feed`)
 * pozisyon açabildiği coinler. YALNIZ EKLENİR (add-only): Classic kümesinin
 * tamamı aynı sırayla başta durur, yeni piyasa sona eklenir; 1.3 istemcisinin
 * bildiği hiçbir sembol düşmez.
 *
 * PAXG buraya girer ama `CLASSIC_COINLER`e GİRMEZ: grid-feed'in yedek fiyatı
 * (FALLBACK_PRICES) yalnız Classic üçlüsünde vardır ve PAXG için yedek fiyat
 * yazmak uydurma sayı olurdu. Akış yoksa PAXG'nin künyesi `OFFLINE`dır ve
 * para hareketi yapan her yol işlem yapmaz (grid-feed `getQuotedPrice`).
 * JUP buraya GİRMEZ: JUP yalnız SK terminalinde (`sk-terminal`) yaşar.
 */
export const PRO_COINLER = [...CLASSIC_COINLER, 'PAXG'] as const satisfies readonly IlanEdilenCoin[];

export type ProCoin = (typeof PRO_COINLER)[number];

/** Pro (ActiveMission) bu coinde pozisyon açabilir mi. */
export const proKapsamda = (deger: unknown): deger is ProCoin =>
  typeof deger === 'string' &&
  (PRO_COINLER as readonly string[]).includes(deger.trim().toUpperCase());

/** Günlük piyasa teklifinin yönü — şema yorumundaki küme, artık zorlanıyor. */
export const GECERLI_TEKLIF_YONLERI = ['ATTACK', 'REINFORCE'] as const;

export type TeklifYonu = (typeof GECERLI_TEKLIF_YONLERI)[number];

/**
 * Kapsam sorusu. Büyük/küçük harf duyarsız; boşluk kırpılır.
 *
 * ⚠ `as` ile SUSTURULMAZ, gerçekten DENETLENİR ([[feedback_cast_iddiadir]]):
 * dış girdi burada daraltılır, çağıran tarafta değil.
 */
export const coinKapsamda = (deger: unknown): deger is IlanEdilenCoin =>
  typeof deger === 'string' &&
  (ILAN_EDILEN_COINLER as readonly string[]).includes(deger.trim().toUpperCase());

/** Classic fiyat yolu bu coini fiyatlayabilir mi (ilan edilmiş olmak YETMEZ). */
export const classicKapsamda = (deger: unknown): deger is ClassicCoin =>
  typeof deger === 'string' &&
  (CLASSIC_COINLER as readonly string[]).includes(deger.trim().toUpperCase());

export const teklifYonuGecerli = (deger: unknown): deger is TeklifYonu =>
  typeof deger === 'string' &&
  (GECERLI_TEKLIF_YONLERI as readonly string[]).includes(deger.trim().toUpperCase());
