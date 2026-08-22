/**
 * AYLIK GRANT SAYACI — tek matematik, üç çağrı yeri.
 *
 * Neden ayrı dosya: aynı formül üç yerde ayrı ayrı yazılmıştı (webhook,
 * cron, satın alma). Birinde değişip diğerinde değişmemesi = ya çift grant
 * ya sıfır grant. Formül tektir; çağrı yerleri onu ithal eder.
 *
 * ÇAPA KURALI (2026-08-10): sayaç `startsAt`ten değil ÇAPADAN sayar.
 * Çapa normalde startsAt'tir. Yalnız LAPSE SONRASI YENİDEN ABONELİKTE
 * geri kaydırılır — çünkü abonelik bitip oyuncu aynı takvim ayında geri
 * döndüğünde eski monthIndex yeniden üretiliyor, SubscriptionGrantLog
 * "zaten verildi" deyip atlıyor ve oyuncu ÖDEYİP HİÇBİR ŞEY ALMIYORDU.
 */

export interface GrantAnchored {
  startsAt: Date;
  grantAnchorAt?: Date | null;
}

/** Sayacın başlangıç noktası — çapa yoksa startsAt. */
export function grantAnchorOf(sub: GrantAnchored): Date {
  return sub.grantAnchorAt ?? sub.startsAt;
}

/**
 * monthIndex = çapadan bu yana TAM GEÇEN ay sayısı. **0 = henüz bir ay dolmadı.**
 *
 * ═══ 🔴 ÜÇ KUSUR BİRDEN KAPANDI (2026-08-21) ═════════════════════════════
 * Eski gövde: `Math.max(1, (yıl farkı)*12 + (ay farkı))` — üç ayrı hata:
 *
 * **(1) CLAMP, JOB'UN KENDİ GUARD'INI ÖLDÜRÜYORDU.** `subscription-monthly-grant.job`
 * içinde şu kapı duruyor ve tasarımı KENDİ YORUMUYLA söylüyor:
 *     if (monthIndex < 1) { // İlk ay — first-grant zaten … atandı.
 * Sayaç `Math.max(1, …)` yüzünden ASLA 1'in altına inmiyordu → o dal ÖLÜ KODDU.
 * Ölçüm: ±400 günlük süpürmede `<1` dönen **0/801**. Sonuç, prod defterinde
 * birebir görülüyor — HER abonelikte:
 *     2026-07-26 EARLY_ADOPTER idx=0  ·  2026-07-27 MONTHLY_RENEWAL idx=1
 * yani hoş geldin paketinden BİR GÜN sonra tam bir aylık paket daha.
 *
 * **(2) GÜN BİLEŞENİ YOKTU** — yalnız takvim ayı farkına bakıyordu. 12 Haziran'da
 * başlayan abone `idx=2`yi 12 Ağustos'ta değil **1 Ağustos'ta** aldı (prod kaydı).
 * Yani her tick, yıldönümünde değil ayın 1'inde ateşliyordu.
 *
 * **(3) YEREL SAAT** — `getMonth()/getFullYear()` yerel; tarihler UTC saklanıyor
 * ve `ecosystem.config.js` TZ pinlemiyor. Aynı an, sunucu saatine göre farklı
 * index üretebilirdi. Artık tümü `getUTC*`.
 *
 * ÖLÇÜLEN BÜYÜKLÜK (gerçek IAP hattı, 3 yıl): tasarım sözleşmesi
 * **paket sayısı = ödeme sayısı** iken kod yıl1'de 13 ödemeye **14 paket**,
 * yıl2'de 25'e 26, yıl3'te 37'ye 38 veriyordu — **abonelik ömrü başına +1,
 * ve ofset geri kapanmıyordu.**
 *
 * ⚠ TEK BAŞINA YETMEZ: webhook yolu `applyMonthlyGrantForOriginalTx`e `now`
 * olarak **gelecek dönemin bitişini** (`newExpiresAt`) geçiyordu; o da ayrı
 * düzeltildi. Yalnız biri düzeltilirse fazlalık kapanmaz (ya da çift grant doğar).
 *
 * Deterministik: Apple webhook replay edilirse aynı değer döner →
 * SubscriptionGrantLog(subscriptionId, MONTHLY_RENEWAL, monthIndex) idempotency hit.
 */
export function computeMonthIndex(anchor: Date, now: Date): number {
  let months =
    (now.getUTCFullYear() - anchor.getUTCFullYear()) * 12 +
    (now.getUTCMonth() - anchor.getUTCMonth());

  // YILDÖNÜMÜ ÇİVİSİ — ay SINIRI değil, ayın GÜNÜ.
  // Ay sonu kırpması: 31 Ocak çapalı abonelik Şubat'ta 28'inde tick alır
  // (Apple da o gün faturalandırır). Kırpma olmasaydı Şubat'ı tamamen
  // atlar, tick'i bir ay GEÇ alırdı.
  const ayinSonGunu = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const yildonumuGunu = Math.min(anchor.getUTCDate(), ayinSonGunu);
  if (now.getUTCDate() < yildonumuGunu) months -= 1;

  return months;
}

/**
 * `now` anında tam olarak `index` üretecek çapayı verir (now - index ay).
 * Yeniden abonelikte kullanılır: verilen index'i o an grant ederiz, çapa da
 * bir sonraki ay index+1 üretecek şekilde kurulur — sayaç monoton devam eder,
 * eski hayatın log'larıyla çakışmaz.
 */
/**
 * AY EKLE/ÇIKAR — AY SONU KIRPMALI, UTC (2026-08-22'de tek sembole çıkarıldı).
 *
 * ⚠ `setMonth` GÜN TAŞIRIR: 31 Ocak + 1 ay → "31 Şubat" → 3 Mart. Bu davranış
 * bu dosyada ZATEN teşhis edilmişti (`computeMonthIndex` round-trip'i bozuyordu:
 * 1096 gün × 24 index = 26.304 vakada **313 bozuk**) ve ay sonu kırpmasıyla
 * çözülmüştü — ama çözüm `anchorForIndex`in İÇİNE gömülüydü, yani AYNI TUZAK
 * abonelik bitiş tarihinde ikinci kez kuruldu.
 *
 * Ölçüldü (2026-08-22, 2026-01-01→2029-12-31, 1.461 gün): `setMonth` ile
 * kırpmalı hesap **27 günde** ayrışıyor, toplam **37 fazla gün**, en büyük
 * sapma **+3 gün** (31 Ocak → 3 Mart). Sapmanın yönü HER ZAMAN oyuncunun
 * lehine — yani hak süresi sessizce UZUYOR.
 *
 * Aynı düzeltmeyi ikinci kez İCAT ETMEK yerine, var olanı PAYLAŞIYORUZ.
 */
export function addMonthsUTC(d: Date, n: number): Date {
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + n;
  const sonGun = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(
    Date.UTC(y, m, Math.min(d.getUTCDate(), sonGun),
      d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds()),
  );
}

export function anchorForIndex(now: Date, index: number): Date {
  // Gövde `addMonthsUTC`e devredildi — kırpma kuralı TEK yerde yaşasın.
  return addMonthsUTC(now, -index);
}
