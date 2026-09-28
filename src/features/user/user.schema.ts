import { z } from 'zod';

/**
 * KULLANICI ADI SÖZLEŞMESİ — TEK KAYNAK.
 *
 * NEDEN VAR (2026-08-05, canlı kayıt kilidi): iki ayrı yerde İKİ FARKLI kural
 * vardı. `POST /users` (hesabın gerçekten açıldığı yer) min 3 / max 30 + "harfle
 * başla" deseni isterken, `POST /auth/check-username` (kullanıcıya "bu isim
 * müsait" diyen yer) yalnızca min 3 / max 32 bakıyordu. Yani "1player" ya da
 * 31 karakterlik bir isim önce MÜSAİT deniyor, kullanıcı avatarını seçip son
 * adıma geldiğinde 400 ile geri çevriliyordu — hem de artık geri dönemeyeceği
 * bir noktada. Kayıt olamayan kullanıcı hiçbir zaman ödeme yapamaz.
 *
 * İstemcinin giriş alanı da düzeltildi, ama esas savunma BURASI: kuralı kim
 * sorarsa sorsun aynı cevabı almalı. Bu sabit hem kontrol ucunda hem oluşturma
 * ucunda hem de komut şemasında kullanılır; ikinci bir kopya AÇILMAMALIDIR.
 *
 * Kural KASITLI olarak eski `POST /users` kuralının BİREBİR aynısıdır: mevcut
 * hiçbir kayıt yolu daralmaz, yalnızca kontrol ucu gerçeği söylemeye başlar.
 */
export const usernameSchema = z
  .string()
  .min(3, 'Username must be at least 3 characters')
  .max(30, 'Username must be at most 30 characters')
  .regex(
    /^[a-zA-Z][a-zA-Z0-9_.]*$/,
    'Username must start with a letter and can only contain letters, numbers, underscores, and dots',
  );

// Metin KASITLI olarak eski üretim mesajının ilk cümlesini korur ("Birth date
// is required"): mesaja bakan hiçbir istemci bozulmasın. Alan adı ve örnek
// eklendi, çünkü hatayı gören kişinin ne göndereceğini bilmesi gerekir.
const BIRTH_DATE_MESSAGE =
  'Birth date is required and must be a valid date (birthDate, e.g. 1990-01-01)';

/**
 * DOĞUM TARİHİ SÖZLEŞMESİ — TEK KAYNAK.
 *
 * NEDEN VAR (2026-08-05): alan ZORUNLU'ydu ama şemada HİÇ YOKTU; yalnızca
 * `user.mapper` içinde elle kontrol ediliyordu. Yani hem Swagger dokümanı hem de
 * şemaya bakan her istemci alanı görmüyor, göndermiyor ve son adımda 400 yiyordu.
 *
 * `null`/`true` gibi değerler ÖZELLİKLE ELENİR: `new Date(null)` 1970 verir ve
 * 1970 doğumlu biri yaş kapısından rahatça geçerdi — yani "alan yok" hâli sessizce
 * "56 yaşında" anlamına gelirdi. Ön işleme, tarihe çevrilebilir gerçek tipleri
 * (metin/sayı/Date) dışarıda bırakmadan bu kaçağı kapatır.
 */
export const birthDateSchema = z.preprocess(
  value =>
    typeof value === 'string' || typeof value === 'number' || value instanceof Date
      ? value
      : undefined,
  z.coerce.date({ errorMap: () => ({ message: BIRTH_DATE_MESSAGE }) }),
);

/** Kullanıcı oluşturma isteği/komutu şemaları. */
export const createUserSchema = z.object({
  body: z.object({
    username: usernameSchema,
    platform: z.enum(['IOS', 'ANDROID', 'WEB'], {
      required_error: 'platform is required',
      invalid_type_error: 'Invalid platform value',
    }),
    // 17+ yaş kapısı bu alana dayanır; sözleşmenin görünür yeri burasıdır.
    birthDate: birthDateSchema,
    avatarUrl: z.string().url().optional(),
    name: z.string().optional(),
  }),
});

/**
 * MİSAFİR S3 (§2.1) — misafir yaratılış isteği. createUserSchema'ya
 * DOKUNULMAZ (K3: ayrı uç = mevcut kayıt hunisinde sıfır değişiklik).
 * username YOK — kod adını sunucu üretir (K4). Yaş kapısı assertAdult'ta.
 */
export const createGuestUserSchema = z.object({
  body: z
    .object({
      platform: z.enum(['IOS', 'ANDROID', 'WEB'], {
        required_error: 'platform is required',
        invalid_type_error: 'Invalid platform value',
      }),
      birthDate: birthDateSchema.optional(),
    })
    // M6 · S-web-1 (WEB-MIMARI-NOTU §9 D8): WEB misafirinde doğum tarihi
    // yaratılışta İSTEĞE BAĞLI, bağlamada zorunlu (guest.service). IOS ve
    // ANDROID sözleşmesi DEĞİŞMEZ: alan yoksa aynı 400 mesajı.
    .superRefine((body, ctx) => {
      if (body.platform !== 'WEB' && body.birthDate === undefined) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['birthDate'], message: BIRTH_DATE_MESSAGE });
      }
    }),
});

/** WEB misafirinin doğum tarihi taşımadığı hâl — yalnız bu platformda. */
export const guestBirthDateOptional = (platform: unknown, rawBirthDate: unknown): boolean =>
  platform === 'WEB' && rawBirthDate === undefined;

export const createUserCommandSchema = z.object({
  id: z.string().min(1),
  email: z.string().email(),
  provider: z.string(),
  identities: z.record(z.string(), z.array(z.string())),
  platform: z.enum(['IOS', 'ANDROID', 'WEB'], {
    required_error: 'platform is required',
    invalid_type_error: 'Invalid platform value',
  }),
  username: usernameSchema,
  avatarUrl: z.string().url().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']),
  isVerified: z.boolean(),
  name: z.string().optional(),
  birthDate: z.date(),
});

/** Kullanıcı güncelleme isteği/komutu şemaları. */
export const updateUserSchema = z.object({
  body: z
    .object({
      avatarUrl: z.string().url().optional(),
      name: z.string().optional(),
      roles: z.array(z.string()).optional(),
    })
    .strict(),
});

export const updateUserCommandSchema = z.object({
  id: z.string().min(1),
  avatarUrl: z.string().url().optional(),
  name: z.string().optional(),
  roles: z.array(z.string()).optional(),
});

/** E-posta doğrulama/Onay şemaları. */
export const verificationRequestSchema = z.object({
  body: z.object({
    email: z.string().email(),
  }),
});

export const confirmationRequestSchema = z.object({
  body: z.object({
    email: z.string().email(),
    code: z.string().length(6),
  }),
});
