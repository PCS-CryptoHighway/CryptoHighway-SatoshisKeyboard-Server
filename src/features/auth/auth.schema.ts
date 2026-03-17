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
    type: z.enum(['reset-password', 'signup', 'pre-verify']),
    code: z.string().length(4),
  }),
});

export const checkEmailSchema = z.object({
  body: z.object({
    email: z.string().email(),
  }),
});

export const checkUsernameSchema = z.object({
  body: z.object({
    username: z.string().min(3).max(32),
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
