/**
 * EMİR PENCERESİ KANONU — istemci hiçbir süreyi KENDİ UYDURMAZ (PK-compliance-31)
 *
 * ═══ KAPATILAN KUSUR ═══════════════════════════════════════════════════════
 * `PriceSheet` (item pazarının emir verme sheet'i) oyuncuya bir son-kullanma
 * penceresi seçtiriyor — hazır seçenekler + serbest bir `custom` tamburu.
 * Sunucu tarafında bu pencereleri TANIMLAYAN hiçbir şey YOKTU:
 * `marketOrderExpiryInputSchema` **herhangi bir geçerli ISO tarihini** kabul
 * ediyor, tek kontrol `expiresAt > now`du.
 *
 * Yani "TimeWindow kanonu" diye anılan şey **hiç var olmamıştı**; pencereleri
 * TEK BAŞINA istemci tanımlıyordu. İki sonucu var:
 *   1. İstemci ile sunucu aynı soruya farklı cevap verebilir ve kimse
 *      göremez — ayrışmayı ölçen bir kapı yok.
 *   2. Bizim istemcimiz DIŞINDAN gelen bir istek (uç nokta kimlik doğrular
 *      ama gövdeyi istemci kurar) emri **3000 yılına** kadar açık bırakabilir;
 *      o emir defterde sonsuza dek durur. Kimse bir hata görmez.
 *
 * ═══ SINIRLAR NEREDEN GELDİ — UYDURULMADI, ÖLÇÜLDÜ ═════════════════════════
 * `PriceSheet.swift`in tamburları ölçüldü: gün 0…30 · saat 0…23 · dakika 0…59,
 * ve 0/0/0 zaten yasak (`isExpiryWindowValid`, 2026-08 düzeltmesi). Yani
 * istemcinin ÜRETEBİLECEĞİ en uzun pencere **30g 23s 59d**, en kısası
 * **1 dakika**. Kanon tam olarak buna oturtuldu:
 *
 *   · `never`  → `expiresAt = null` (süresiz emir; kaldırılmadı)
 *   · süreli   → **[1 dakika, 31 gün]**
 *
 * ⚠ Üst sınır 31 gün, 30 değil: istemcinin 30g23s59d'si tam sınıra dayanıyor
 * ve saat farkı/gecikme yüzünden bir kıl payı taşması REDDEDİLMEMELİ. Bir
 * doğrulama kuralı, koruduğu şeyden dar olursa meşru işi keser — ve kesilen
 * şey burada oyuncunun emridir.
 *
 * ⚠ HİÇBİR MEVCUT SEÇENEK KALDIRILMADI. `custom` duruyor, `never` duruyor.
 * Kapatılan şey oyuncunun yapabildiği bir şey değil, KİMSENİN yapmaması
 * gereken bir şey ([[feedback_transform_dont_delete]]).
 *
 * ⚠ Bu dosya İKİ DEPO tarafından okunur: sunucu doğrulaması ve iOS nöbeti
 * (`tools/numbers/emir_penceresi_guard.py`). Sayılar burada TEK yerde durur;
 * iki yüzey aynı pencereyi başka türlü tanımlarsa oyuncu iki farklı şey sanır.
 */

/** Hazır pencereler — saniye cinsinden. `PriceSheet.ExpiryType` ile AYNI küme. */
export const EMIR_PENCERELERI = {
  tenMin: 10 * 60,
  oneHour: 60 * 60,
  oneDay: 24 * 60 * 60,
  threeDays: 3 * 24 * 60 * 60,
  sevenDays: 7 * 24 * 60 * 60,
} as const;

/** Serbest (`custom`) pencerenin sınırları — saniye. */
export const EMIR_PENCERESI_MIN_SN = 60; // 1 dakika
export const EMIR_PENCERESI_MAX_SN = 31 * 24 * 60 * 60; // 31 gün

/**
 * 🔴 `never`IN GERÇEK TELİ — VE BU SATIR BENİ BİR REGRESYONDAN KURTARDI.
 *
 * İstemcinin `ExpiryType.never` dalı literal `'never'` GÖNDERMİYOR; sabit bir
 * uzak tarih gönderiyor: `2099-12-31T23:59:59Z`. Bunu ben ölçmedim —
 * `tests/marketplace/order-expiry-window.test.ts` (2026-08'de yazılmış, bu
 * sözleşmeyi tam olarak çapalamak için) üst sınırı koyduğum anda KIRMIZI yandı
 * ve sebebi ADIYLA söyledi: *"never → expiresAt must be at most 2678400s"*.
 *
 * Yani o test olmasaydı 31 günlük sınır, oyuncunun **süresiz emrini canlıda
 * reddedecekti** — kapatmaya çalıştığım kusurun aynısını üreterek.
 *
 * ⇒ Bu tel `never` olarak TANINIR ve pencere kuralına TABİ DEĞİLDİR. Eski
 * istemciler bozulmaz. Bir gün istemci literal `'never'`e geçerse bu sabit
 * kalabilir; iki yazım da aynı şeyi söyler ve ikisi de sınırsızdır.
 */
export const NEVER_TELI = '2099-12-31T23:59:59Z';
const NEVER_MS = new Date(NEVER_TELI).getTime();

export type EmirPenceresiHatasi =
  | { ok: true }
  | { ok: false; sebep: 'gecmis'; message: string }
  | { ok: false; sebep: 'cok-kisa'; message: string }
  | { ok: false; sebep: 'cok-uzun'; message: string };

/**
 * Bir `expiresAt` kanona uyuyor mu. `null` = `never`, her zaman geçerli.
 *
 * ⚠ `simdi` PARAMETRE: içeride `Date.now()` çağıran bir doğrulayıcı, zaman
 * sınırındaki davranışını sınayamaz (`subscription.predicate.ts`in aynı
 * dersi). Test tam sınırı buradan çiviler.
 */
export function emirPenceresiGecerli(
  expiresAt: Date | null,
  simdi: Date,
): EmirPenceresiHatasi {
  if (expiresAt === null) return { ok: true };
  // `never` teli — pencere DEĞİL, "sınırsız"ın istemcideki yazımı.
  if (expiresAt.getTime() === NEVER_MS) return { ok: true };
  const fark = Math.round((expiresAt.getTime() - simdi.getTime()) / 1000);
  if (fark <= 0) {
    return { ok: false, sebep: 'gecmis', message: 'expiresAt must be in the future' };
  }
  if (fark < EMIR_PENCERESI_MIN_SN) {
    return {
      ok: false,
      sebep: 'cok-kisa',
      message: `expiresAt must be at least ${EMIR_PENCERESI_MIN_SN}s from now`,
    };
  }
  if (fark > EMIR_PENCERESI_MAX_SN) {
    return {
      ok: false,
      sebep: 'cok-uzun',
      message: `expiresAt must be at most ${EMIR_PENCERESI_MAX_SN}s from now`,
    };
  }
  return { ok: true };
}
