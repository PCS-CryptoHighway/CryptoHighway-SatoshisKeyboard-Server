import { z } from 'zod';

const normalizedEmail = z.string().trim().toLowerCase().email();
const hexToken = z.string().regex(/^[0-9a-f]{64}$/i, 'Invalid token');

export const preRegistrationRequestSchema = z.object({
  body: z.object({
    email: normalizedEmail,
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
