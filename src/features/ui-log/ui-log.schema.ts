import z from 'zod';
import { assertNoPii } from '../../core/validation/pii-gate';

/* ───────────────────────────────────────────────────────────────────────────
 * `/logs/error` ÜST SINIRLARI + PII KAPISI (2026-08-22 · PK-guvenlik-06)
 *
 * ══ İKİZ EKRAN KURALI ══
 * PII kapısı `/analytics/events` `props` alanına kondu. Bu uç ONUN İKİZİDİR:
 * aynı istemciler, aynı tür yük, aynı `Json` sütunu. Tek yerde kapatılan
 * kusur ikizinde yaşar — üstelik burada yara DAHA GENİŞTİ:
 *   • `meta: z.record(z.any())` — anahtar deseni yok, değer denetimi yok.
 *     `.strict()` yalnız ÜST alanları kapatıyor, `meta` içeriğine dokunmuyor.
 *   • `message` `.min(1)` ama `.max()` YOK; `stack`/`url`/`userAgent`/
 *     `appVersion`/`locale`/`userId` de tamamen sınırsızdı.
 *
 * ══ NEDEN 'secret' MODU — ANALYTICS'TEKİ ALLOWLIST BURAYA KONULAMAZ ══
 * İki üretici okundu, şekilleri UYUŞMUYOR:
 *   iOS (`AuthTelemetry` · `FunnelTelemetry`): düz [String:String] — ama
 *       `meta["install_id"] = UUID().uuidString` → 36 KARAKTER, jeton
 *       tavanı 32'nin ÜSTÜNDE.
 *   RN (`src/services/log/log.service.ts`): `meta = { args: [...console.error
 *       argümanlarının serileştirilmişi], platform: { os, version } }` →
 *       DİZİ ve İÇ İÇE NESNE.
 * Jeton allowlist'i burada uygulansaydı HER iOS olayı (36 > 32) ve HER RN
 * olayı (iç içe şekil) 400 dönerdi; "PII kapısı" adı altında çökme
 * telemetrisinin tamamı kapanırdı. Bu yüzden ikizlik KURALIN HARFİYLE değil
 * DİSİPLİNİYLE kurulur: iki uçta da REDDEDEN bir sunucu kapısı vardır,
 * ama her kapı kendi kanalının ölçülmüş yüküne göre biçilir.
 *
 * ⚠ RN'in `args` alanı bu ucun en gerçek sızıntı yoludur: `console.error(user)`
 * bütün bir kullanıcı nesnesini serileştirir. `assertNoPii` bu yüzden İÇ İÇE
 * yürür — yalnız üst düzeye bakan bir kapı tam da asıl kanalı ıskalardı.
 *
 * ══ UZUNLUK TAVANLARI — VE KARDEŞ KALEMİN EKSENİ ══
 * Gövdenin tamamı zaten 32kb'de sınırlı (route'ta 413, `validator`dan ÖNCE).
 * Buradaki tavanlar TEK ALANIN o bütçenin tamamını yutmasını engeller.
 * Ölçülen gerçek yükler çok altta kalır: iOS `message` = "auth_fail step=…
 * code=…" (~60 karakter), RN `message` = console argümanının stringi.
 *
 * 🔴 SAYILAR KARDEŞ SÜİTLE ÇAKIŞTIRILARAK SEÇİLDİ, uydurulmadı. İlk denemede
 * `message` 4096'ya çekilmişti ve PK07'nin gövde-tavanı nöbetini KIRDI:
 * `tests/app/logs-limiter.test.ts` → "sınırın ALTINDAKİ gövde normal geçmeli
 * (tavan ucu öldürmemeli)" 8kb'lık bir `message` yollayıp 201 bekliyor.
 * O nöbetin ekseni GÖVDE BOYUTU, bu kalemin ekseni İÇERİK. Kendi keyfî
 * payımla onun ölçülmüş iddiasını ezmek, tam da "kapı ölçümü öldürmesin"
 * kuralının ihlaliydi. Tavan bu yüzden 8kb'ın ÜSTÜNE (16kb) konur; 33kb'lık
 * gövde yine 413 döner çünkü boyut sınırı zincirde ÖNCE gelir.
 * ─────────────────────────────────────────────────────────────────────────── */
const MAX_MESSAGE_LEN = 16384;
const MAX_STACK_LEN = 16384;
const MAX_URL_LEN = 2048;
const MAX_USER_AGENT_LEN = 256;
const MAX_APP_VERSION_LEN = 64;
const MAX_LOCALE_LEN = 64;
const MAX_USER_ID_LEN = 128;

const uiLogBodySchema = z
  .object({
    message: z.string().min(1, 'message is required').max(MAX_MESSAGE_LEN),
    stack: z.string().max(MAX_STACK_LEN).optional(),
    url: z.string().max(MAX_URL_LEN).optional(),
    userAgent: z.string().max(MAX_USER_AGENT_LEN).optional(),
    appVersion: z.string().max(MAX_APP_VERSION_LEN).optional(),
    locale: z.string().max(MAX_LOCALE_LEN).optional(),
    meta: z.record(z.any()).optional(),
    userId: z.string().max(MAX_USER_ID_LEN).optional(), // client optionally sends; we don't trust for auth
  })
  .strict()
  /**
   * Kapı gövdenin TAMAMINA uygulanır, yalnız `meta`ya değil: `message` RN'de
   * `JSON.stringify(ilkArgüman)` olabilir ve e-postayı `meta` kadar kolay
   * taşır. İki alan için iki kapı yazmak, ikisinden birini güncellemeyi
   * unutmanın kapısıdır.
   *
   * ⚠ Kusurlu DEĞER mesaja YAZILMAZ; `validator` middleware'i Zod `path` ve
   * `message`ini 400 gövdesine basar (`${i.path.join('.')}: ${i.message}`).
   * Güvenli olmayan anahtar ADI da echo edilmez — `assertNoPii` onun yerine
   * konumsal işaret (`<key#N>`) döndürür.
   */
  .superRefine((body, ctx) => {
    // `as` YOK (cast bir iddiadır, denetim değil): yayma ile üretilen nesne
    // yapısal olarak `Record<string, unknown>`a uyar, iddia gerekmez.
    for (const offender of assertNoPii({ ...body }, { mode: 'secret' })) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [offender],
        message: 'field rejected by PII gate',
      });
    }
  });

export const createUiLogRequestSchema = z.object({
  body: uiLogBodySchema,
});

export const listUiLogQuerySchema = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  limit: z
    .string()
    .optional()
    .transform(v => (v ? Number(v) : undefined))
    .refine(v => v === undefined || (Number.isInteger(v) && v > 0 && v <= 200), 'limit must be 1-200'),
});

export type ListUiLogQuery = z.infer<typeof listUiLogQuerySchema>;

export type CreateUiLogBody = z.infer<typeof createUiLogRequestSchema>['body'];
