import { createLogger, format, transports } from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';
import path from 'path';
import util from 'util';
import { createHash } from 'crypto';

const logLevel = process.env.LOG_LEVEL || 'info';
const { combine, timestamp, errors, splat, printf, colorize } = format;

/* ═══════════════════════════════════════════════════════════════════════════
 * SIR REDAKSİYONU — 2026-08-22
 *
 * KUSUR NEYDİ: redaksiyon YALNIZ `src/core/middlewares/error.ts` içindeydi ve
 * yalnız `req.body` / `req.query` için koşuyordu. Yani hata middleware'inden
 * GEÇMEYEN her log satırı ham sır yazıyordu. Ölçülen iki canlı sızıntı:
 *   • refund.service.ts → `logger.info('refund.google.start', { purchaseToken, … })`
 *     (Google Play purchaseToken düz metin, üç ayrı çağrı yerinde)
 *   • push.service.ts   → `${delivery.token}` (FCM cihaz token'ı, mesaj içinde)
 *
 * NEDEN BU ÇÖZÜM: redaksiyonun doğru katmanı ÇAĞRI YERİ DEĞİL, TRANSPORT'tur —
 * yeni bir `logger.info` yazan hiç kimsenin bunu hatırlaması gerekmez. Winston
 * formatı olarak `printf`ten hemen ÖNCE takılır; satır üretilmeden son sözü o
 * söyler.
 *
 * ⚠ BU FORMAT STRING İNTERPOLASYONUNU GÖREMEZ. `logger.warn(\`… ${token}\`)`
 * yazıldığında sır MESAJIN İÇİNDEDİR; anahtar-tabanlı hiçbir redaksiyon onu
 * yakalayamaz. O sınıf `tests/core/logger-redaction.test.ts` içindeki KAYNAK
 * NÖBETİ ile kapatılır. "Redaksiyon ekledim" demek TEK BAŞINA vakum başarısıdır.
 * ═════════════════════════════════════════════════════════════════════════ */

/**
 * Hassas anahtar DESENİ — bilerek tam-ad DEĞİL.
 * error.ts'teki tam-ad kümesinde `purchasetoken` YOKTU; `Set.has('purchasetoken')`
 * false dönüyor, sır olduğu gibi yazılıyordu. Desen `token` içeren HER adı yakalar.
 */
const SENSITIVE_KEY_PATTERN =
  /token|secret|password|passwd|apikey|api_key|authorization|credential|jws|signedpayload|signed_payload|receipt/i;

/**
 * 🔴 `receipt` NEDEN BU LİSTEDE (K-9, 2026-08-29).
 *
 * `purchase.service.ts` iki yerde ham gövde logluyor:
 *   `logger.debug('purchase.start', { command })`  ← `command.receipt`
 *   `logger.info('processPurchase.success', { data })` ← `data.receipt`
 * Desende `token` VARDI ama `receipt` YOKTU ⇒ maskelenmiyordu. Ve Google
 * yolunda `receipt` **`purchaseToken`un kendisidir**: canlı bir yetki sırrı
 * düz metin olarak diske yazılıyordu.
 *
 * ⚠ `refund.service` aynı iş için ZATEN `maskSecret` kullanıyordu — yani
 * doğru desen depoda vardı, satın alma yolu almamıştı ([[feedback_ikiz_ekran]]).
 *
 * ⚠ Yanlış pozitif riski ölçüldü: sonek muafiyeti (`id|hash|masked|…$`)
 * `receiptId` gibi adları zaten dışarıda bırakıyor; kodda o adla bir alan
 * bugün yok, ama kural ileriye dönük de doğru davranır.
 */

/**
 * Desene TAKILAN ama SIR OLMAYAN anahtarlar: kayıt kimliği, zaten hash'lenmiş
 * değer, sayaç/tip/zaman damgası. Kör redaksiyon bunları da silerse destek ve
 * mutabakat imkânsızlaşır (ölçülen gerçek adlar: `tokenId` = DeviceToken satır
 * kimliği, `apiKeyId` = ApiKey satır kimliği, `tokenHash` = sha256).
 * Sonek çapalı (`$`) — `idToken` gibi bir ad buradan KAÇAMAZ.
 */
const NON_SECRET_KEY_SUFFIX = /(id|hash|masked|fingerprint|count|type|length|at)$/i;

/**
 * Muafiyetin muafiyeti: `password` ASLA muaf tutulmaz.
 * Bir parola hash'i sırrın "zararsız izi" DEĞİLDİR — çevrimdışı kırılabilir
 * kimlik malzemesidir, yani `passwordHash` yukarıdaki `hash$` muafiyetinden
 * yararlanmamalıdır. Bu depoda böyle bir alan bugün YOK (ölçüldü); kural
 * gelecekte yazılacak kod içindir — muafiyet listeleri sessizce genişler.
 */
const NEVER_EXEMPT_KEY_PATTERN = /password|passwd/i;

const isSensitiveKey = (key: string) =>
  SENSITIVE_KEY_PATTERN.test(key) &&
  (NEVER_EXEMPT_KEY_PATTERN.test(key) || !NON_SECRET_KEY_SUFFIX.test(key));

/**
 * Yalnız DÜZ nesne/dizi içine inilir.
 *
 * NEDEN: naif bir derin-kopya redaktörü `Object.entries()` ile Error / Date /
 * Prisma `Decimal` / Buffer üzerinden geçerse bunları SESSİZCE `{}` yapar —
 * Error'ın `message`/`stack`'i numaralandırılabilir DEĞİLDİR. `refund.google.error`
 * tam olarak `{ error }` logluyor; bu koruma olmadan "redaksiyon" hatanın
 * kendisini yok ederdi. Sır sızıntısını kapatırken teşhisi kör etmek takas değil,
 * ikinci bir kusurdur. Anahtar seviyesindeki redaksiyon değer TİPİNDEN bağımsız
 * çalıştığı için asıl savunma zaten kaybolmaz.
 */
const isPlainObject = (v: unknown): v is Record<string, unknown> => {
  if (typeof v !== 'object' || v === null) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
};

/**
 * Hassas anahtarları `[REDACTED]` ile değiştirir. GİRDİYİ DEĞİŞTİRMEZ — her
 * seviyede yeni nesne döner (aynı `info` iki transport tarafından paylaşılıyor;
 * yerinde mutasyon çağıranın nesnesini de bozardı).
 */
export const redactSensitive = (value: unknown, depth = 0): unknown => {
  if (depth > 6) return value;
  if (Array.isArray(value)) return value.map(v => redactSensitive(v, depth + 1));
  if (!isPlainObject(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    out[k] = isSensitiveKey(k) ? '[REDACTED]' : redactSensitive(v, depth + 1);
  }
  return out;
};

/**
 * Sırrın KENDİSİNİ değil, KORELASYON PARMAK İZİNİ logla.
 * Formül `device.service.ts`teki mevcut `mask()` emsalinin AYNISIDIR
 * (sha256 → hex → ilk 8) — ikinci bir maskeleme lehçesi doğmasın diye tek
 * tanım burada tutulur ve dışa verilir.
 */
export const maskSecret = (value: string): string =>
  createHash('sha256').update(value).digest('hex').slice(0, 8);

/** Satır üretilmeden önceki son savunma; `printf`in hemen ÜSTÜNE takılır. */
const redactFormat = format((info: any) => {
  if (info.meta !== undefined) info.meta = redactSensitive(info.meta);
  // `logger.error({ message: {...} })` biçiminde nesne mesaj da olabiliyor.
  if (isPlainObject(info.message)) info.message = redactSensitive(info.message);
  return info;
});

/**
 * Kök dışındaki tüm alanları `meta` içine taşı ve kökten sil.
 * (metadata() kullanmıyoruz; tek kaynak burası.)
 */
const hoistRestToMeta = format((info: any) => {
  const keep = new Set(['timestamp', 'level', 'message', 'stack']);
  const meta: Record<string, unknown> = info.meta ?? {};
  for (const key of Object.keys(info)) {
    if (!keep.has(key) && key !== 'meta') {
      meta[key] = info[key];
      delete info[key];
    }
  }
  info.meta = meta;
  return info;
});

/** Tek printf; satırı burada üret */
export const makeTransportFormat = (useColors = false) =>
  combine(
    useColors ? colorize() : format(i => i)(), // no-op for files
    timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    errors({ stack: true }),
    splat(),
    hoistRestToMeta(),
    // hoist'tan SONRA, printf'ten ÖNCE: tüm kök alanlar artık `meta` içinde,
    // tek yerden taranır ve satır henüz üretilmemiştir.
    redactFormat(),
    printf((info: any) => {
      const msg =
        typeof info.message === 'object' && info.message !== null
          ? util.inspect(info.message, { depth: null, colors: false })
          : String(info.message ?? '');

      const metaStr =
        info.meta && Object.keys(info.meta).length
          ? ' ' + util.inspect(info.meta, { depth: null, colors: false })
          : '';

      const stack = info.stack ? `\n${info.stack}` : '';
      return `[${info.timestamp}] ${info.level}: ${msg}${metaStr}${stack}`;
    }),
  );

const logger = createLogger({
  level: logLevel,

  // 🔹 Burayı sade bırak: printf YOK; hoist YOK; metadata() YOK.
  // Sadece stack ve splat gibi genel dönüştürmeler kalsın (isteğe bağlı).
  format: combine(errors({ stack: true }), splat()),

  transports: [
    new transports.Console({
      level: logLevel,
      format: makeTransportFormat(true), // renkli konsol
    }),
    new DailyRotateFile({
      filename: path.join(__dirname, '../../logs/application-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      maxFiles: '14d',
      zippedArchive: true,
      level: 'info',
      format: makeTransportFormat(false), // dosya için düz renk
    }),
    new DailyRotateFile({
      filename: path.join(__dirname, '../../logs/error-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      level: 'error',
      maxFiles: '30d',
      zippedArchive: true,
      format: makeTransportFormat(false),
    }),
  ],

  exceptionHandlers: [
    new transports.File({ filename: path.join(__dirname, '../../logs/exceptions.log') }),
  ],
  rejectionHandlers: [
    new transports.File({ filename: path.join(__dirname, '../../logs/rejections.log') }),
  ],
});

export default logger;
