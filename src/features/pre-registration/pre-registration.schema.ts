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
  }),
});

export const preRegistrationVerifyCommandSchema = z.object({
  email: z.string().email(),
  token: z.string(),
});
