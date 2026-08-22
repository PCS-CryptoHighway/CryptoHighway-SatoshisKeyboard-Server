import { Router, json, type Request, type RequestHandler } from 'express';
import { validator } from '../../core/middlewares/validator';
import { createUiLogRequestSchema } from './ui-log.schema';
import { createUiLogHandler } from './ui-log.controller';
import { createRateLimiter } from '../../core/middlewares/rate-limit';
import { ErrorCode, HttpError } from '../../core/types/error';

/**
 * UI HATA LOGU — PUBLIC UÇ.
 *
 * ═══ KUSUR (PK-güvenlik-07, 2026-08-22) ══════════════════════════════════
 * Bu router `app.ts`te `app.use(authenticator)`dan ÖNCE mount edilir
 * (SEMBOL: `app.use('/logs', uiLogRouter)`): token istemez, herkes POST
 * edebilir ve HER POST bir Prisma INSERT'tir (`createUiLog` → uiErrorLog).
 * Buna rağmen bu uçta NE kendi hız sınırı NE kendi gövde sınırı vardı —
 * dosyada `rateLimit` importu bile yoktu. Üstündeki tek koruma
 * `networkShieldLimiter`dı: dakikada 1200, üstelik TÜM uçlarla PAYLAŞILAN
 * bir tavan. Yani tek bir cihaz, hiç kimlik göstermeden, dakikada yüzlerce
 * satır yazdırabiliyordu.
 *
 * Nasıl görünüyordu: hiç. Sessiz kayıp — disk/fatura büyür, gerçek hata
 * kayıtları gürültünün içinde kaybolur, kimse bir "hata" görmez.
 *
 * Alet zaten AYNI DEPODA duruyordu (`core/middlewares/rate-limit.ts` →
 * `createRateLimiter`; emsal: `analytics.route.ts` SEMBOL `ingestLimiter`),
 * sadece bu uca uygulanmamıştı.
 *
 * ═══ NEDEN İKİ KATMAN (tek anahtar YETMEZ) ═══════════════════════════════
 * Burada anahtar seçimi tek başına çözüm değil, çünkü uç KİMLİKSİZ:
 *
 *  · Yalnız IP anahtarlarsak → tek NAT (ev/ofis/okul Wi-Fi) arkasındaki
 *    oyuncular birbirinin kotasını yer; biri çökme fırtınası yaşarken
 *    diğerinin hata raporu sessizce düşer. (`rate-limit.ts`in doğduğu kilit.)
 *  · Yalnız installId anahtarlarsak → anahtarı SALDIRGAN üretir. Başlığı her
 *    istekte değiştirip sonsuz kova açar; sınır tiyatroya döner.
 *
 * Bu yüzden ikisi birden takılır:
 *  1. `uiLogNetworkLimiter` — IP anahtarlı, dakikada 120. Döndürülemez;
 *     gerçek sel tavanı budur. Ölçü: cihaz payının (30) dört katı, yani bir
 *     NAT arkasındaki dört cihaz aynı anda çökse bile duvara toslamaz.
 *  2. `uiLogDeviceLimiter` — installId anahtarlı, dakikada 30. Adil pay:
 *     kimliğini bildiren cihaz komşusunun trafiğinden etkilenmez.
 *
 * Başlık YOKSA cihaz sınırı IP'ye düşer — sınır kaybolmaz. (Aynı doktrin:
 * `registrationKeyGenerator` e-posta yoksa IP kovasına düşer.) Kimliğini
 * bildirmeyen istemcinin kovasını komşusuyla paylaşması, sınırın buharlaşmasına
 * yeğdir.
 *
 * ═══ TEST ORTAMI: TAVAN BİLEREK AÇIK BIRAKILDI ═══════════════════════════
 * `rate-limit.ts`teki katmanlar test koşumunda 10.000'e çekilir; sebebi
 * suite'lerin aynı IP'den onlarca istek atması. BURADA bu KASITLI OLARAK
 * yapılmadı: bu ucun tavanı testin ta KONUSUDUR ve ölçüldü — `/logs`a istek
 * atan BAŞKA hiçbir suite yok (grep: tests/ altında `/logs` geçmiyor).
 * Tavanı testte kapatmak, kapının kendi kurulumunu ölçmesine yol açardı.
 */

const MINUTE = 60 * 1000;

/** Cihaz kimliği başlığı — istemcinin kendini tanıttığı tek kanal. */
export const UI_LOG_INSTALL_HEADER = 'x-install-id';

/** Cihaz payının tavanı (dk). */
export const UI_LOG_DEVICE_LIMIT = 30;

/** Ağ (IP) selinin tavanı (dk) — installId döndürerek aşılamaz. */
export const UI_LOG_NETWORK_LIMIT = 120;

/** Bu uca özel gövde tavanı. Global ayrıştırıcının varsayılanı 100kb'dır. */
export const UI_LOG_BODY_LIMIT = '32kb';

/** Anahtarı olmayan istek için son çare: IP. Sınır asla buharlaşmaz. */
export function uiLogNetworkKey(req: Request): string {
  return `ip:${req.ip ?? 'unknown'}`;
}

/**
 * Cihaz anahtarı. Başlık değeri 64 karaktere KIRPILIR: kova adını saldırgan
 * yazıyor ve sayaç süreç belleğinde tutuluyor — kırpılmazsa 8kb'lık başlıkla
 * belleğe yazı yazdırılabilirdi. 64, `analytics.route.ts`teki
 * `installId: z.string().max(64)` ile aynı ölçüdür.
 */
export function uiLogDeviceKey(req: Request): string {
  const raw = req.headers[UI_LOG_INSTALL_HEADER];
  const installId = Array.isArray(raw) ? raw[0] : raw;
  if (typeof installId === 'string' && installId.trim().length > 0) {
    return `install:${installId.trim().slice(0, 64)}`;
  }
  return uiLogNetworkKey(req);
}

export const uiLogNetworkLimiter = createRateLimiter({
  windowMs: MINUTE,
  limit: UI_LOG_NETWORK_LIMIT,
  keyGenerator: uiLogNetworkKey,
  code: ErrorCode.RATE_LIMITED_NETWORK,
  message: 'Too many error reports from this network. Please try again in a minute.',
});

export const uiLogDeviceLimiter = createRateLimiter({
  windowMs: MINUTE,
  limit: UI_LOG_DEVICE_LIMIT,
  keyGenerator: uiLogDeviceKey,
  code: ErrorCode.RATE_LIMITED,
  message: 'Too many error reports from this device. Please try again in a minute.',
});

const parseUiLogBody = json({ limit: UI_LOG_BODY_LIMIT });

/**
 * GÖVDE TAVANI — `app.ts`te, GLOBAL `express.json()`DAN ÖNCE mount EDİLMELİDİR
 * (SEMBOL: `app.use('/logs', uiLogBodyGuard)`).
 *
 * ⚠ TUZAK: bu ayrıştırıcıyı bu dosyada `router.use(...)` ile takmak NO-OP'tur.
 * `app.ts`teki global `app.use(express.json())` router'dan çok önce çalışır ve
 * gövdeyi ZATEN ayrıştırmış olur (body-parser `req._body` görünce çekilir).
 * Yani ilk ayrıştırıcı kazanır; 32kb'ın bir anlamı olması için bu uca giden
 * yolda İLK ayrıştırıcı bu olmalıdır. Mount `/logs` ile YOLA BAĞLIDIR: diğer
 * public uçların (ör. `/market`, `/analytics`) gövde tavanını daraltmaz.
 *
 * ⚠ İKİNCİ TUZAK: body-parser'ın fırlattığı hata `HttpError` DEĞİLDİR ve
 * `errorMiddleware` yalnız `HttpError`ın statüsüne saygı duyar — ham hâlde
 * 413, istemciye 500 olarak dönerdi ("sunucu çöktü" gibi görünen bir sınır).
 * Bu yüzden hata burada kanonik `HttpError(413, ...)`e çevrilir.
 */
export const uiLogBodyGuard: RequestHandler = (req, res, next) => {
  parseUiLogBody(req, res, (err?: unknown) => {
    const parseError = err as { type?: string; status?: number } | undefined;
    if (parseError && (parseError.type === 'entity.too.large' || parseError.status === 413)) {
      next(
        new HttpError(
          413,
          'Log payload too large. Please shorten the report.',
          { limit: UI_LOG_BODY_LIMIT },
          ErrorCode.LIMIT_REACHED,
        ),
      );
      return;
    }
    next(err as Error | undefined);
  });
};

const router = Router();

/**
 * @openapi
 * /logs/error:
 *   post:
 *     summary: UI hata logu oluştur
 *     tags: [UiLog]
 *     security: []
 *     parameters:
 *       - in: header
 *         name: X-Install-Id
 *         required: false
 *         schema:
 *           type: string
 *           maxLength: 64
 *         description: >
 *           Kurulum kimliği. Gönderilirse cihaz kendi hız-sınırı kovasını alır;
 *           gönderilmezse kova IP ile paylaşılır (aynı ağdaki cihazlar birbirini
 *           etkiler).
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [message]
 *             properties:
 *               level:
 *                 type: string
 *                 example: error
 *               message:
 *                 type: string
 *               stack:
 *                 type: string
 *               userAgent:
 *                 type: string
 *               url:
 *                 type: string
 *     responses:
 *       201:
 *         description: Log oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *       400:
 *         description: Validation hatası
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       413:
 *         description: Gövde 32kb sınırını aştı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       429:
 *         description: Hız sınırı (cihaz veya ağ kovası doldu)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
// Sınırlar `validator`dan ÖNCE zincire girer: geçersiz gövde de bir istektir ve
// maliyeti (ayrıştırma + doğrulama) sınırın ARKASINDA kalmalıdır.
router.post(
  '/error',
  uiLogNetworkLimiter,
  uiLogDeviceLimiter,
  validator(createUiLogRequestSchema),
  createUiLogHandler,
);

export default router;
