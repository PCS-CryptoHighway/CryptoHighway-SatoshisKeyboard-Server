import { z } from 'zod';

const normalizedEmail = z.string().trim().toLowerCase().email();
const hexToken = z.string().regex(/^[0-9a-f]{64}$/i, 'Invalid token');

/**
 * KANAL — ham değer BURADA reddedilmez, RAPOR katmanında kapalı kümeye düşer.
 *
 * ═══ KUSUR: yorum bir GARANTİ veriyordu, kod TAM TERSİNİ yapıyordu ═══════
 * Buradaki eski yorum "Uymayan değer REDDEDİLMEZ (kayıt kaybolmasın)" diyordu.
 * Ama altındaki `.regex(/^[a-z0-9_-]+$/, 'Invalid source')` uymayan değeri
 * TAM OLARAK reddediyordu: `validator(preRegistrationRequestSchema)` rotanın
 * ÖNÜNDE duruyor (bkz. pre-registration.route.ts), yani zod patlayınca istek
 * 400 alıyor ve **ön-kaydın kendisi kayboluyordu**.
 *
 * NASIL GÖRÜNÜYORDU: `document.referrer` host'u gerçek hayatta noktalıdır —
 * `l.instagram.com`, `t.co`, `com.google.android.gm`. Bunların hiçbiri
 * `^[a-z0-9_-]+$` ile eşleşmez. Landing sayfası bugün kazara kurtuluyor,
 * çünkü noktaları İSTEMCİ TARAFINDA kırpıp gönderiyor. Ama uca POST eden
 * BAŞKA her çağıran (iOS, paylaşım bağlantısı, curl, ileride bir kampanya
 * aracı) ham host'u yollar → 400 → e-posta ASLA kaydedilmez. Kanal uğruna
 * kaydın kendisini kaybetmek bu dosyanın kendi yazdığı EN KÖTÜ takastır.
 *
 * NEDEN BU ÇÖZÜM: doğrulama katmanı yalnız BOYUT sınırı koyar (kötüye
 * kullanım payloadına karşı); anlamlandırma servis katmanının işidir
 * (`kanal()` normalize eder, `kanonikKanal()` kapalı kümeye indirger).
 * Böylece yorumun verdiği söz ile kodun davranışı AYNI şey olur.
 *
 * ⚠ "serbest metin yok" kuralı KALDIRILMADI, DOĞRU KATMANA taşındı: raporun
 * gördüğü uzay 4 kanal + `unknown` ile KAPALIDIR (bkz. KANONIK_KANALLAR).
 * Ham değeri saklamak bilinçli — kanal listesi büyüdüğünde geçmiş kohort
 * YENİDEN eşlenebilir; kapalı bir kolona yazsaydık eşlenemeyen ilk kohort
 * sonsuza dek `unknown` kalırdı ve "ilk kohort BİR KEZ gelir".
 */
const channel = z.string().trim().max(200).optional();

export const preRegistrationRequestSchema = z.object({
  body: z.object({
    email: normalizedEmail,
    source: channel,
  }),
});

export const preRegistrationVerifySchema = z.object({
  query: z.object({
    email: normalizedEmail,
    token: hexToken,
    format: z.enum(['json']).optional(), // ?format=json → JSON döndür
    lang: z.enum(['en', 'tr']).optional(), // mail dilinden taşınır → success maili + landing dönüşü
  }),
});

// FIX (audit LOW): kullanılmayan preRegistrationVerifyCommandSchema kaldırıldı (sıfır referans).
