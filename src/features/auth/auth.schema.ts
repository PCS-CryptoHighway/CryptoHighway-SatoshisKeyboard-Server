import { z } from 'zod';
import { usernameSchema } from '../user/user.schema';

/**
 * Doğrulama kodu gönderme isteği şeması.
 *
 * `intent` OPSİYONELDİR ve tek değeri vardır: 'signup'. Bu alan kapı
 * anahtarıdır (T0-8): kayıt niyetiyle gelen istek, e-posta ZATEN kayıtlıysa
 * kod almaz — çakışmayı huninin SONUNDA (5 ekran + kod doğrulama sonrası)
 * değil, İLK adımda öğrenir. Alanın opsiyonel olması bilinçli: aynı uç
 * şifre-sıfırlama ve yeniden-doğrulama akışlarının da kapısıdır; onlar
 * kayıtlı e-postaya kod GÖNDERMEK ZORUNDADIR ve eski istemciler bu alanı
 * hiç göndermez. intent'siz istek = bugünkü davranış, değişmez.
 */
export const verifyRequestSchema = z.object({
  body: z.object({
    email: z.string().email(),
    intent: z.enum(['signup']).optional(),
  }),
});

/**
 * Doğrulama kodunu onaylama isteği şeması.
 */
export const confirmVerificationSchema = z.object({
  body: z.object({
    email: z.string().email(),
    type: z.enum(['reset-password', 'signup', 'pre-verify']),
    code: z.string().length(4),
  }),
});

export const checkEmailSchema = z.object({
  body: z.object({
    email: z.string().email(),
  }),
});

/**
 * "Bu kullanıcı adı müsait mi?" ucu.
 *
 * Kural `POST /users` ile BİREBİR AYNI kaynaktan gelir (`usernameSchema`).
 * Eskiden burada gevşek bir kopya vardı (min 3 / max 32, desen yok) ve uç,
 * hesap açılışında reddedilecek bir isme "müsait" diyordu — kullanıcı huninin
 * son adımında kilitleniyordu. Buradaki cevap, oradaki cevabın TAAHHÜDÜDÜR.
 */
export const checkUsernameSchema = z.object({
  body: z.object({
    username: usernameSchema,
  }),
});

export const resetPasswordSchema = z.object({
  body: z.object({
    email: z.string().email(),
    resetToken: z.string(),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters long')
      .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
      .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
      .regex(/\d/, 'Password must contain at least one number')
      .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special character'),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email: z.string().email(),
    password: z.string().min(1),
  }),
});
