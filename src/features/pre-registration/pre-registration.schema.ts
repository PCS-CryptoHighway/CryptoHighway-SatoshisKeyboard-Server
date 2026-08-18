import { z } from 'zod';

const normalizedEmail = z.string().trim().toLowerCase().email();
const hexToken = z.string().regex(/^[0-9a-f]{64}$/i, 'Invalid token');

/**
 * KANAL — serbest metin BİLEREK yasak.
 *
 * Sınırsız bir `source` alanı veri kalitesini bitirir: "Instagram",
 * "instagram ", "IG", "insta" aynı kanalı DÖRT satır yapar ve rapor
 * anlamsızlaşır. Bu yüzden biçim dar: küçük harf + rakam + `-_`, en fazla
 * 32 karakter. Uymayan değer REDDEDİLMEZ (kayıt kaybolmasın) — istek
 * seviyesinde kırpılır/normalize edilir, çözülemezse `unknown` yazılır.
 */
const channel = z
  .string()
  .trim()
  .toLowerCase()
  .max(32)
  .regex(/^[a-z0-9_-]+$/, 'Invalid source')
  .optional();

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
