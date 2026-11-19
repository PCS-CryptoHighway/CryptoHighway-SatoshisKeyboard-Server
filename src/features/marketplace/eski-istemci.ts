/**
 * E09 — ESKİ İSTEMCİ AYIRACI (App Store'daki 1.x CryptoHighway)
 *
 * ═══ NİYE VAR ════════════════════════════════════════════════════════════
 * Coin ağı (KARAR 25) adetleri telde METİN taşır ("0.5"). 1.x iOS istemcisi
 * aynı alanları sıkı `Int` ile çözer (`PairSnapshotData.availableForSale: Int`,
 * `PairSnapshotBids.quantity: Int`, `MarketQuoteData.quantity: Int`,
 * `MarketPlaceOrderData.quantity: Int`); tek bir metin adet bütün yanıtı
 * düşürür. Coin ağı 1.x'te hiç var olmadı: o istemciye coin çifti GÖSTERİLMEZ,
 * coin ağına gelirse bildiği hata yolunu (404) görür. SK istemcileri hiçbir
 * şey kaybetmez.
 *
 * ═══ AYIRAÇ NEREDEN ══════════════════════════════════════════════════════
 * Sunucuda sürüm başlığı sözleşmesi yok. 1.x iOS `User-Agent`ı ezmez
 * (APIClient.send yalnız Content-Type / Accept koyar), dolayısıyla URLSession
 * varsayılanı gelir: `CryptoHighway/<CFBundleVersion> CFNetwork/… Darwin/…`
 * (aynı gözlem: `leaderboard/olu-slug.ts`).
 *
 * ═══ EŞİK (ölçüldü, App Store Connect salt okuma, 2026-11-19) ════════════
 *   sürüm 1.0 build 2–70 · 1.1 build 1–3 · 1.2 build 71–388 · 1.3 build 390–397
 *   (mağazadaki 1.3 = build 397) · sürüm 2.0 (SK) build 2001–2016.
 * 398–2000 arası hiç build yok; sınır 2.0'ın İLK build'idir.
 *
 * ═══ YÖN ═════════════════════════════════════════════════════════════════
 * `CryptoHighway/` ile başlayıp build'i okunamayan UA (ör. "CryptoHighway/1.3")
 * ESKİ sayılır: yanlış tarafta kalan 1.x oyuncusu ekranı kaybeder, yanlış
 * tarafta kalan SK build'i yok (hepsi tamsayı ≥ 2001 yollar). `CryptoHighway/`
 * ile başlamayan her şey (okhttp = Android, tarayıcı = web, UA'sız = sunucu içi
 * çağrı / test) YENİ sayılır — onlardan hiçbir şey eksilmez.
 */

/** Sürüm 2.0'ın (SK) ilk build numarası; altı 1.x'tir. */
export const SK_ILK_BUILD = 2001;

const ON_EK = 'CryptoHighway/';
const BUILD_DESENI = /^CryptoHighway\/(\d+)(?:\s|$)/;

/** Ham `User-Agent` → 1.x istemcisi mi. */
export function eskiIstemciUa(ua: string | null | undefined): boolean {
  if (typeof ua !== 'string') return false;
  const metin = ua.trim();
  if (!metin.startsWith(ON_EK)) return false;
  const m = BUILD_DESENI.exec(metin);
  if (!m) return true;
  return Number(m[1]) < SK_ILK_BUILD;
}

/** İstek 1.x istemcisinden mi geliyor (Express `req`; `get` yoksa ham başlıklar). */
export function eskiIstemciMi(req: {
  get?: (ad: string) => string | undefined;
  headers?: Record<string, string | string[] | undefined>;
}): boolean {
  const ham = typeof req.get === 'function' ? req.get('user-agent') : req.headers?.['user-agent'];
  return eskiIstemciUa(Array.isArray(ham) ? ham[0] : ham);
}
