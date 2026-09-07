/**
 * ZORLA-GÜNCELLEME SÜRÜM DİLBİLGİSİ (2026-09-07, PK-guvenlik-02'nin AÇIK YARISI)
 *
 * ═══ KAPATILAN SESSİZ KAYIP ══════════════════════════════════════════════
 * `minVersion` sahadaki bozuk bir build'i durduracak TEK koldur. Zincirin
 * iOS yarısı 2026-08-22'de bağlandı (`AppInfoViewModel.isBelowMinVersion` +
 * `AppCoordinator` SEMBOL `enforceMinVersionGate`) ve `SemanticVersion`
 * bilerek **FAIL-OPEN**tir: ayrıştıramadığı bir değerde kapıyı AÇIK bırakır,
 * çünkü yanlış tetiklenen bir zorla-güncelleme hiç tetiklenmeyenden pahalıdır.
 *
 * Sunucu yarısı ise HER ŞEYİ kabul ediyordu: `z.string().min(1)`. İki kural
 * birleşince şu doğuyordu —
 *
 *   operatör  PUT /app-info/IOS  { "minVersion": "1.2.3-beta" }   → **200 OK**
 *   iOS       SemanticVersion.components("1.2.3-beta")            → **nil**
 *   sonuç     kol KURULU GÖRÜNÜR, gerçekte ÖLÜDÜR
 *
 * Ve bu ölüm YALNIZCA ihtiyaç duyulduğu gün fark edilirdi: bozuk build zaten
 * sahadayken. Sessiz kayıp tam olarak budur — kimse bir hata görmez, kapı
 * kapanmaz, kimse durumu ÖĞRENMEZ.
 *
 * ═══ KURAL: SUNUCU, iOS'UN ALT KÜMESİDİR ═════════════════════════════════
 * Doğru yön TEK yöndür. Sunucu iOS'un ayrıştıramayacağı bir şeyi kabul
 * ederse kol sessizce ölür; iOS'un kabul edeceği bir şeyi reddederse yalnız
 * operatöre "başka yaz" der. O yüzden bu dilbilgisi KASTEN daha dardır:
 *
 *   iOS `components()`  : boş değil · en çok 3 parça · her parça `Int` ve ≥ 0
 *                         (Swift `Int("+1") == 1` olduğu için "+1.2.3" geçer)
 *   sunucu              : YALNIZ rakam · parça başına ≤ 9 hane · 1-3 parça
 *
 * Kabul ettiğimiz her dize iOS'un da ayrıştırdığı bir dizedir. Tersi DEĞİL.
 * ⚠ Bu ilişki `tests/app/min-version-dilbilgisi.test.ts`te ÇİVİLİDİR ve
 *   testin bir yarısı Swift KAYNAĞINI okur: iOS kuralı değişirse süit kırılır
 *   ([[feedback_ikiz_ekran]] — tek yerde kapatılan kusur ikizinde yaşar).
 */

/** 1-3 nokta ayrılmış rakam öbeği; parça başına en çok 9 hane (taşma yok). */
const SURUM_DILBILGISI = /^\d{1,9}(?:\.\d{1,9}){0,2}$/;

/** Bu dizeyi iOS'un `SemanticVersion.components` ayrıştırabilir mi? */
export const surumAyristirilabilir = (raw: unknown): boolean =>
  typeof raw === 'string' && SURUM_DILBILGISI.test(raw);

/**
 * Operatöre GÖRÜNÜR hata metni. "invalid" demek yetmez: reddin sebebi
 * kolun ÖLECEK olmasıdır ve mesaj bunu söyler.
 */
export const SURUM_HATASI =
  'must be 1-3 dot-separated numbers (e.g. "1.2.0") — the client cannot parse ' +
  'anything else and the force-update gate would silently fail open';
