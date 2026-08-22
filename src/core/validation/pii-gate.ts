/**
 * SUNUCU TARAFI PII KALKANI — PK-guvenlik-06 (2026-08-22).
 *
 * ══ KUSUR NEYDİ ══════════════════════════════════════════════════════════
 * Telemetri PII kapısı YALNIZ İSTEMCİDEYDİ. iOS tarafında
 * `AuthTelemetry.acceptToken` gerçek bir kapı: temizlemez, KABUL EDER ya da
 * REDDEDER (`AnalyticsManager.gate` ve `FunnelTelemetry.emit` ondan geçer).
 * Sunucuda ise `props`/`meta` için PII adına HİÇBİR kapı yoktu —
 * `grep -rn 'acceptToken|pii' src/` → SIFIR.
 *
 * Asimetrinin bedeli: kapı istemcide olduğu için, kapıyı ATLAYAN her istemci
 * (jailbreak, elle atılan curl, kaçak bir çağrı noktası, gelecekte yazılacak
 * ikinci bir üretici) e-postayı/jetonu DOĞRUDAN `Json` sütununa yazabiliyordu.
 * `AnalyticsManager.swift`in kendi yorumu bunu zaten söylüyor: "e-posta
 * yazsaydı doğrudan DB'ye düşerdi". Söylenen doğruydu; SUNUCUDA karşılığı yoktu.
 *
 * ══ NEDEN İKİ FARKLI KAPI — ÖLÇÜLDÜ, VARSAYILMADI ════════════════════════
 * Kalemin ilk taslağı "tek kural kümesi, iki kanala aynen uygula" diyordu.
 * İki kanalın GERÇEK yükü okunduğunda bunun canlıyı keseceği görüldü:
 *
 *   • `/analytics/events` `props` — TEK üretici `AnalyticsManager.flush()`.
 *     Değerler zaten `acceptToken`tan geçmiş; hepsi kısa jeton
 *     ("oauth" · "terminal" · "sub.premium" · "9.99"). `install_id` ve
 *     `sessionId` props'un İÇİNDE DEĞİL, üst düzey ayrı alanlar.
 *     → Burada ALLOWLIST (jeton biçimi) uygulanabilir.
 *
 *   • `/logs/error` `meta` — İKİ üretici var ve şekilleri UYUŞMUYOR:
 *       iOS  : düz [String:String] + `install_id` = `UUID().uuidString`
 *              (36 KARAKTER — jeton tavanı 32'nin ÜSTÜNDE)
 *       RN   : `log.service.ts` → `{ args: [...serialize(console.error argümanları)],
 *              platform: { os, version } }` — DİZİ ve İÇ İÇE NESNE.
 *     → Burada allowlist uygulanırsa HER iOS olayı (install_id 36 > 32) ve
 *       HER RN olayı (iç içe şekil) 400 döner. Yani "PII kapısı" adı altında
 *       telemetrinin TAMAMI kapatılırdı.
 *     → Burada yalnız DENYLIST (tartışmasız sır/PII şekilleri) uygulanır.
 *
 * ══ DENYLIST'TE OLMAYANLAR — VE NEDENİ ═══════════════════════════════════
 * Taslak iki kural daha istiyordu; ikisi de ÖLÇÜMLE düştü:
 *
 *   ✗ "6+ haneli bitişik sayı dizisi REDDEDİLİR"
 *     `AnalyticsManager.trackPurchase` → `price: "\(product.price)"` ve
 *     `product.price` MAĞAZA YEREL PARA BİRİMİNDEDİR. Hedef global
 *     (bkz. Launch Decisions). IDR/VND/COP vitrinlerinde bir IAP fiyatı
 *     rutin olarak 7 hane: "1499000". Bu kural `purchase_success`i tam da
 *     yüksek-kupürlü pazarlarda 400'e düşürürdü — MONEY IN hunisinin en
 *     pahalı olayı, sessizce, yalnız bazı ülkelerde kaybolurdu.
 *     Telefon/kart endişesi bunun yerine AŞAĞIDAKİ iki DAR kuralla karşılanır
 *     (E.164 `+` öneki · 13-19 hane + Luhn) — ikisi de fiyattan ayrışır.
 *
 *   ✗ "UUID/IDFV biçimi REDDEDİLİR"
 *     BİZİM `install_id`imiz bir UUID'dir ve sunucu onu birinci sınıf alan
 *     olarak zaten kabul ediyor (`eventSchema.installId`). Şekle bakarak
 *     "bizim kurulum kimliğimiz" ile "cihazın IDFV'si" ayrılamaz. Kural
 *     uygulansaydı her olay 400 dönerdi. Kimliği ŞEKİL değil KANAL belirler.
 *
 * Kalan kurallar bilerek DAR: hiçbir meşru yükte görülmeyen, tartışmasız
 * sır/PII şekilleri. Yanlış-pozitif riski ölçülen iki üreticide SIFIR.
 *
 * ⚠ KAPI REDDEDER, TEMİZLEMEZ. Sessiz temizleme bozuk istemciyi GÖRÜNMEZ
 * kılar ve "kırpılmış e-posta" hâlâ okunabilir kalır — istemci tarafındaki
 * kararın aynısı (`AuthTelemetry.acceptToken` yorumu).
 */

/** Jeton tavanı — `AuthTelemetry.acceptToken`: `raw.count <= 32`. */
const TOKEN_MAX_LEN = 32;
/** Noktalı uzun jeton = alan adı/e-posta şüphesi — Swift'te `count > 24`. */
const TOKEN_DOT_MAX_LEN = 24;
/**
 * Swift: `CharacterSet.alphanumerics.union(CharacterSet(charactersIn: "._-:"))`.
 * ⚠ `alphanumerics` Unicode'da ASCII'den geniştir; burada BİLEREK ASCII'ye
 * daraltıldı. Sunucu kapısının istemciden DAHA GEVŞEK olması kabul edilemez —
 * daha DAR olması yalnızca istemcinin hiç göndermediği şekli reddeder.
 */
const TOKEN_CHARSET = /^[A-Za-z0-9._:-]+$/;

/** Kartın Luhn sağlaması — 13-19 haneli SAF sayı dizileri için. */
function passesLuhn(digits: string): boolean {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let n = digits.charCodeAt(i) - 48;
    if (double) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    double = !double;
  }
  return sum % 10 === 0;
}

/**
 * Kart numarası şüphesi. ⚠ Yalnız değerin TAMAMI hane/boşluk/tire ise bakılır.
 * Harf içeren hiçbir şey aday değildir — bu, `install_id` gibi UUID'lerin
 * hanelerinin tesadüfen Luhn'dan geçip olayı düşürmesini imkânsız kılar.
 */
function looksLikeCardNumber(raw: string): boolean {
  const trimmed = raw.trim();
  if (!/^[\d ,-]+$/.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  return passesLuhn(digits);
}

/**
 * TARTIŞMASIZ sır/PII şekilleri. Serbest METİN alanlarında (message · stack ·
 * console.error argümanları) allowlist uygulanamaz; kapı budur.
 */
export function looksLikeSecret(raw: string): boolean {
  if (raw.length === 0) return false;

  // E-posta — kalemin adını taşıyan asıl tehdit.
  if (/[^\s@]+@[^\s@]+\.[A-Za-z]{2,}/.test(raw)) return true;

  // JWT / Firebase kimlik jetonu. `eyJ` = base64('{"'). Sözlüğümüzün tamamı
  // snake_case küçük harf; büyük "J" içeren bir jeton meşru yükte yok.
  if (/eyJ[A-Za-z0-9_-]{5,}/.test(raw)) return true;

  // `Authorization` başlığının gövdeye kopyalanması.
  if (/^\s*bearer\s+\S/i.test(raw)) return true;

  // E.164 telefon. `+` öneki şart — fiyat jetonlarında `+` YOKTUR, bu yüzden
  // "1499000" (IDR fiyatı) ile "+905551234567" ayrışır.
  if (/\+\d[\d\s().-]{7,}\d/.test(raw)) return true;

  // Ödeme kartı (yalnız saf sayı dizisi + Luhn).
  if (looksLikeCardNumber(raw)) return true;

  // Sağlayıcı sırları — kaza eseri gövdeye düşen anahtarlar.
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(raw)) return true;
  if (/\bsk_(live|test)_[A-Za-z0-9]{8,}/.test(raw)) return true;
  if (/\bAIza[0-9A-Za-z_-]{20,}/.test(raw)) return true;
  if (/\bgh[pousr]_[A-Za-z0-9]{20,}/.test(raw)) return true;
  if (/\bxox[baprs]-[A-Za-z0-9-]{10,}/.test(raw)) return true;

  return false;
}

/** Ortak biçim gövdesi — uzunluk tavanı HARİÇ (bkz. `acceptPropToken`). */
function tokenShapeOk(raw: string): boolean {
  if (raw.length === 0) return false;
  if (!TOKEN_CHARSET.test(raw)) return false;
  if (raw.includes('.') && raw.length > TOKEN_DOT_MAX_LEN) return false;
  if (looksLikeSecret(raw)) return false;
  return true;
}

/**
 * `AuthTelemetry.acceptToken` (Swift) ile KURAL KURAL aynı allowlist +
 * yukarıdaki denylist. TEK GERÇEK KAYNAK Swift tarafıdır; buradaki kopya
 * onun sunucu aynasıdır ve ondan yalnızca DAHA DAR olabilir.
 *
 * ⚠ Swift `raw.count` grafem sayar, JS `.length` UTF-16 birimi sayar. Fark
 * yalnız ASCII dışı girdide doğar; `TOKEN_CHARSET` zaten ASCII dışını
 * reddettiği için iki taraf aynı kararı verir.
 */
export function acceptToken(raw: string): boolean {
  if (raw.length > TOKEN_MAX_LEN) return false;
  return tokenShapeOk(raw);
}

/**
 * BİÇİM kapısı — UZUNLUK hariç. `acceptToken`ın uzunluktan arınmış hâli.
 *
 * 🔴 NEDEN AYRI BİR FONKSİYON — ÇAKIŞMA ÖLÇÜLDÜ, VARSAYILMADI (2026-08-22).
 * İlk uygulamada `props` doğrudan `acceptToken`tan geçiriliyordu; bu,
 * KARDEŞ BİR KALEMİN DOĞRU YAPILMIŞ İŞİNİ BOZDU. PK-guvenlik-05 aynı sembole
 * (`eventSchema.props`) değer uzunluğu tavanı koymuştu:
 * `MAX_PROP_VALUE_LEN = 120` — istemcinin yapısal tavanı olan 32'nin 3,75
 * katı, BİLEREK pay bırakılmış ("kapı ölçümü öldürmemeli"; PK-surec-10'un
 * ekleyeceği props için yer). 32'yi burada ikinci kez dayatmak o payı
 * sessizce geri alıyordu ve süitleri kırdı
 * (`props-limits.test.ts` → "tam tavanda (12 anahtar / 120 karakter) → 202").
 *
 * ÇÖZÜM — HER KAPI TEK EKSEN: uzunluk PK-guvenlik-05'in ekseni, İÇERİK
 * bu kalemin ekseni. İki kapı üst üste binerse hangisinin reddettiği
 * belirsizleşir ve biri diğerinin gerekçesini görünmez kılar.
 * Uzunluk tavanı `analytics.route.ts` şemasında kalır; buradan KALDIRILDI.
 *
 * ⚠ Noktalı-uzun kuralı (`> 24`) KALIR: alan adı/e-posta yakalayıcısıdır,
 * yani bir UZUNLUK tavanı değil bir İÇERİK sezgisidir.
 */
export function acceptPropToken(raw: string): boolean {
  return tokenShapeOk(raw);
}

/**
 * Yolun İÇİNDE PII taşınmasını engeller. Kusurlu anahtarın kendisi PII
 * OLABİLİR (`meta: { "ad@ornek.com": "1" }`); `validator` middleware'i Zod
 * `path`ini 400 gövdesine yazdığı için, güvenli olmayan anahtar ADI dışarı
 * ECHO EDİLMEZ — yerine konumsal işaret konur.
 */
function safePathSegment(key: string, index: number): string {
  return acceptToken(key) ? key : `<key#${index}>`;
}

export type PiiScanMode =
  /** Anahtar ve string değerler JETON biçiminde olmalı (analytics `props`). */
  | 'token'
  /** Yalnız tartışmasız sır/PII şekilleri reddedilir (`/logs/error` yükü). */
  | 'secret';

export interface PiiScanOptions {
  mode: PiiScanMode;
  /** İç içe şekil taraması için tavan; aşılırsa REDDEDİLİR (bkz. aşağıda). */
  maxDepth?: number;
  maxNodes?: number;
}

const DEFAULT_MAX_DEPTH = 6;
const DEFAULT_MAX_NODES = 512;

/**
 * Kayıdı PII kapısından geçirir. Dönen dizi BOŞSA temizdir; doluysa her eleman
 * kusurlu alanın (echo-güvenli) yoludur.
 *
 * 🔴 VAKUM KORUMASI — tavan aşılırsa tarama SESSİZCE DURMAZ, REDDEDER.
 * Sessiz durma, "derine gömülmüş PII"yi "temiz yük" ile aynı şekle sokardı:
 * ikisi de boş liste döndürürdü. Aracın başarısızlığı başarısına benzemez.
 */
export function assertNoPii(
  record: Record<string, unknown>,
  options: PiiScanOptions,
): string[] {
  const maxDepth = options.maxDepth ?? DEFAULT_MAX_DEPTH;
  const maxNodes = options.maxNodes ?? DEFAULT_MAX_NODES;
  const offenders: string[] = [];
  let nodes = 0;

  const walk = (value: unknown, path: string, depth: number): void => {
    nodes += 1;
    if (depth > maxDepth || nodes > maxNodes) {
      // Reddet — atlama. (Yukarıdaki VAKUM notu.)
      offenders.push(`${path}: payload too deep or too large to verify`);
      return;
    }

    if (typeof value === 'string') {
      // UZUNLUK burada ölçülmez — o eksen PK-guvenlik-05'in (`MAX_PROP_VALUE_LEN`).
      const rejected = options.mode === 'token' ? !acceptPropToken(value) : looksLikeSecret(value);
      if (rejected) offenders.push(path);
      return;
    }

    if (value === null || typeof value === 'number' || typeof value === 'boolean') {
      return;
    }

    if (Array.isArray(value)) {
      if (options.mode === 'token') {
        // `props` düz olmalı; iç içe şekil `Json` sütununu sınırsız derinleştirir.
        offenders.push(path);
        return;
      }
      value.forEach((item, i) => walk(item, `${path}[${i}]`, depth + 1));
      return;
    }

    if (typeof value === 'object') {
      if (options.mode === 'token') {
        offenders.push(path);
        return;
      }
      Object.entries(value as Record<string, unknown>).forEach(([key, child], i) => {
        const segment = safePathSegment(key, i);
        // Anahtarın KENDİSİ yük olabilir — o yüzden anahtar da kapıdan geçer.
        if (looksLikeSecret(key)) offenders.push(`${path}.${segment}`);
        walk(child, `${path}.${segment}`, depth + 1);
      });
      return;
    }

    // `undefined` / `symbol` / `function`: JSON gövdesinde doğamaz.
    offenders.push(path);
  };

  Object.entries(record).forEach(([key, value], i) => {
    const segment = safePathSegment(key, i);
    // Anahtar uzunluğu da PK-guvenlik-05'in ekseni (`MAX_PROP_KEY_LEN`).
    const keyRejected = options.mode === 'token' ? !acceptPropToken(key) : looksLikeSecret(key);
    if (keyRejected) offenders.push(segment);
    walk(value, segment, 1);
  });

  return offenders;
}
