import { z } from 'zod';

/**
 * Doğrulama kodu gönderme isteği şeması.
 */
export const verifyRequestSchema = z.object({
  body: z.object({
    email: z.string().email(),
  }),
});

/**
 * Doğrulama kodunu onaylama isteği şeması.
 */
export const confirmVerificationSchema = z.object({
  body: z.object({
    email: z.string().email(),
    code: z.string().length(6),
  }),
});
