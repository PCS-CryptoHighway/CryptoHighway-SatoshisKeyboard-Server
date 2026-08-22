/**
 * Analytics ingest — FAZ-0. İLK-PARTİ analytics: üçüncü-parti SDK yok
 * (legal sayfası taahhüdü korunur), veri kendi DB'mizde kalır.
 *
 *   POST /analytics/events  → auth'lu, batch ≤50, kendi rate-limit'i.
 *
 * Event adları snake_case VE bir BEYAZ LİSTEDEN geçer — tek gerçek kaynak
 * `analytics.events.ts` SEMBOL `ALLOWED_EVENTS`. (Bu yorum eskiden taksonomiyi
 * kendi içinde SAYIYORDU: "app_open, screen_view, lfa_session_start,
 * lfa_session_end, trade_submit, trade_filled, purchase_success, purchase_fail,
 * login, signup, tutorial_step". Liste hiçbir şeyi ZORLAMIYORDU ve çürümüştü —
 * `lfa_session_*` ve `tutorial_step` bu ucun tablosuna HİÇ yazılmıyor
 * (o kanal `FunnelTelemetry` → `UiErrorLog`), buna karşılık canlıda yazılan
 * 40+ ad burada hiç geçmiyordu. Yorumda tutulan taksonomi taksonomi değildir.)
 * İstemci userId GÖNDEREMEZ — req.user.uid'den yazılır (spoof edilemez).
 */

import { Router, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { AuthRequest } from '../../core/types/request';
import { HttpError } from '../../core/types/error';
import logger from '../../core/config/logger';
import { assertNoPii } from '../../core/validation/pii-gate';
import { analyticsQueue } from './analytics.queue';
import { isAllowedEvent } from './analytics.events';

const router = Router();

/* ─────────────────────────────────────────────────────────────────────────
 * props ÜST SINIRLARI (2026-08-22 · PK-guvenlik-05)
 *
 * KUSUR NEYDİ: `props` alanı `z.record(z.unknown())` idi — anahtar SAYISI,
 * değer UZUNLUĞU ve toplam BOYUT için hiçbir kapı yoktu. Kardeş alanların
 * hepsi sınırlıyken (`name` .max(64)+regex · `sessionId`/`installId` .max(64)
 * · `events` .max(50)) tek serbest alan buydu. `ingestLimiter` SAYI sınırlar,
 * BOYUT değil: 30 batch × 50 event, her biri ~100kb'a kadar props taşıyabilir
 * ve tek üst sınır `express.json()`ın varsayılan 100kb'ıydı. Yani bir
 * istemci dakikada 150 MB'lık `Json` sütunu yazdırabilirdi; üstelik
 * `z.unknown()` iç içe nesne/dizi de kabul ettiği için şekli de serbestti.
 *
 * TAVAN NEDEN BU SAYILAR — ÖLÇÜLDÜ, uydurulmadı (2026-08-22):
 * `/analytics/events` ucunun BÜTÜN kod tabanında TEK üreticisi var
 * (`AnalyticsManager.flush()`; RN'de üretici yok, `FunnelTelemetry` başka
 * uca gider). O üretici olayı zaten iki kapıdan geçiriyor:
 *   • `AnalyticsManager.gate` → `safe.count < maxProps` (maxProps = 8)
 *   • `AuthTelemetry.acceptToken` → `raw.count <= 32` (anahtar VE değer)
 * Yani bugünkü istemcinin YAPISAL tavanı: 8 anahtar · 32 karakter değer ·
 * en kötü hâlde 561 bayt JSON. Gözlenen gerçek şekiller çok daha dar:
 * props taşıyan 18 `track()` çağrısının HEPSİ tek anahtarlı, en geniş şekil
 * `trackPurchase` (product+kind+price+cur+extra = 5 anahtar).
 *
 * Buradaki tavan o ölçümün ÜSTÜNE konur (anahtar 1,5× · değer 3,75× ·
 * bayt 3,6× pay). Sebep depo diliyle: "ölçmek için konan kapı ÖLÇÜMÜ
 * ÖLDÜRMEMELİ" — sınır bugün canlıda gönderilen bir olayı 400'e düşürseydi
 * huninin alt yarısı sessizce kaybolurdu. Pay, PK-surec-10'un ekleyeceği
 * `paywall_view`/`purchase_start` props'ları için de yer bırakır.
 *
 * ⚠ Bu tavanlar istemci kapısına GÜVENMEZ, onu YEDEKLER: istemci kapısı
 * kaldırılsa/atlansa (jailbreak, elle atılan istek) sunucu yine reddeder.
 * ───────────────────────────────────────────────────────────────────────── */
const MAX_PROP_KEYS = 12;
const MAX_PROP_KEY_LEN = 64; // kardeş alanlarla aynı ölçek (`name`, `sessionId`)
const MAX_PROP_VALUE_LEN = 120;
/** UTF-16 `.length` DEĞİL: depolanan şey BAYTTIR, ölçüsü de bayt olmalı. */
const MAX_PROPS_BYTES = 2048;

/**
 * `z.unknown()` KALDIRILDI. Değer artık kapalı bir kümedir: string · sayı ·
 * boolean. İç içe nesne/dizi REDDEDİLİR — istemci zaten `[String: String]`
 * gönderiyor, iç içe şekil yalnız kaçak bir çağrı noktasından ya da elle
 * atılan bir istekten gelir ve `Json` sütununu sınırsız derinleştirir.
 */
const propsSchema = z
  .record(
    z.string().min(1).max(MAX_PROP_KEY_LEN),
    z.union([z.string().max(MAX_PROP_VALUE_LEN), z.number().finite(), z.boolean()]),
  )
  .refine(p => Object.keys(p).length <= MAX_PROP_KEYS, {
    message: `props accepts at most ${MAX_PROP_KEYS} keys`,
  })
  .refine(p => Buffer.byteLength(JSON.stringify(p), 'utf8') <= MAX_PROPS_BYTES, {
    message: `props must serialize to at most ${MAX_PROPS_BYTES} bytes`,
  })
  /* ───────────────────────────────────────────────────────────────────────
   * PII KAPISI (2026-08-22 · PK-guvenlik-06)
   *
   * KUSUR NEYDİ: yukarıdaki tavanlar BOYUTU ölçüyordu, İÇERİĞİ değil.
   * 12 anahtar × 120 karakterin hepsi geçerli e-posta olabilirdi ve şema
   * bunu 202 ile kabul ederdi. PII kapısı YALNIZ istemcideydi
   * (`AuthTelemetry.acceptToken`); kapıyı atlayan bir istemci — jailbreak,
   * elle atılan istek, yarın yazılacak ikinci bir üretici — doğrudan
   * `Json` sütununa yazardı. İstemci kapısı VARDI, sunucu kapısı YOKTU.
   *
   * NEDEN 'token' MODU: bu ucun tek üreticisi `AnalyticsManager.flush()` ve
   * props zaten istemcide `acceptToken`tan geçiyor. Yani sunucu aynı
   * allowlist'i uyguladığında BUGÜN CANLIDA gönderilen hiçbir şekil
   * düşmez — kapı istemciye GÜVENMEZ, onu YEDEKLER.
   * `installId`/`sessionId` props'un içinde değil, üst düzey ayrı alanlar;
   * bu yüzden 36 karakterlik UUID bu moda hiç uğramaz.
   *
   * ⚠ Kusurlu DEĞER mesaja YAZILMAZ. Zod `message`i hata gövdesine ve
   * loglara akar; e-postayı oraya kopyalamak, sızıntıyı önlerken sızıntıyı
   * ikinci bir yere yazmak olurdu.
   * ─────────────────────────────────────────────────────────────────────── */
  .superRefine((p, ctx) => {
    for (const offender of assertNoPii(p, { mode: 'token' })) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [offender],
        message: 'props value rejected by PII gate',
      });
    }
  });

/* ─────────────────────────────────────────────────────────────────────────
 * OLAY ADI BEYAZ LİSTESİ (2026-08-22 · PK-teknik-17)
 *
 * KUSUR NEYDİ: `name` üzerindeki TEK koruma aşağıdaki snake_case regex'iydi
 * — "biçim doğru olsun", ANLAM hakkında hiçbir şey. Taksonomi diye bir şey
 * yoktu: her çağrı yeri kendi adını icat edebiliyordu ve sunucu hepsini 202
 * ile kabul ediyordu. Bu, aynı ANIN üç ayrı adla yazılmasına yol açmıştı
 * (`purchase_success` · `founder_offer_purchase_success` ·
 * `event_pack_purchase`) ve `funnel.service.ts` `payerRate`i yalnız
 * birincisini okuduğu için oyunun en pahalı satın alması huninin payına HİÇ
 * girmiyordu. Gelir vardı, ölçüde yoktu.
 *
 * NEDEN BURADA: kapı `name`in KENDİ şemasına takılır, gövdenin içine
 * gömülmez — böylece 400 sebebi tek bir alanda toplanır ve `props`
 * kapılarıyla (yukarıdaki boyut + PII) karışmaz.
 *
 * ⚠ SIRA ÖNEMLİ: `.refine` regex'ten SONRA gelir. Zod, taban şema
 * başarısızsa refinement'ı hiç koşmaz — yani biçimsiz bir ad "taksonomide
 * yok" değil, "snake_case değil" diye reddedilir; hata mesajı sebebi
 * karıştırmaz.
 *
 * ⚠ KUSURLU AD MESAJA YAZILMAZ. `props` PII kapısının aynı kuralı: zod
 * `message`i hata gövdesine ve loglara akar; reddedilen dizeyi oraya
 * kopyalamak, kapıyı kurarken ikinci bir sızıntı yolu açardı.
 * ───────────────────────────────────────────────────────────────────────── */
const eventSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[a-z][a-z0-9_]*$/, 'event name must be snake_case')
    .refine(isAllowedEvent, { message: 'event name is not in the analytics taxonomy' }),
  props: propsSchema.optional(),
  sessionId: z.string().max(64).optional(),
  // N-17 — kurulum kimliği; oran hesabının ön koşulu (bkz. Prisma yorumu).
  installId: z.string().max(64).optional(),
  clientTs: z.number().int().positive().optional(),
});

const batchSchema = z.object({
  platform: z.enum(['ios', 'rn', 'server']).optional(),
  appVersion: z.string().max(32).optional(),
  events: z.array(eventSchema).min(1).max(50),
});

// Ingest'e özel limit: kullanıcı başına dakikada 30 batch (30×50 event tavanı).
const ingestLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 10000 : 30,
  keyGenerator: req => (req as AuthRequest).user?.uid ?? req.ip ?? 'anon',
});

router.post(
  '/events',
  ingestLimiter,
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user?.uid;
      if (!userId) throw new HttpError(401, 'Unauthorized');
      const batch = batchSchema.parse(req.body);

      await analyticsQueue.add('batch', {
        events: batch.events.map(e => ({
          userId,
          name: e.name,
          props: e.props,
          sessionId: e.sessionId,
          installId: e.installId,
          platform: batch.platform ?? 'ios',
          appVersion: batch.appVersion,
          clientTs: e.clientTs,
        })),
      });

      res.status(202).json({ accepted: batch.events.length });
    } catch (error) {
      if (error instanceof z.ZodError) {
        logger.warn('analytics.ingest.invalid', { issues: error.issues.length });
        next(new HttpError(400, 'Invalid analytics batch'));
        return;
      }
      next(error);
    }
  },
);

export default router;
