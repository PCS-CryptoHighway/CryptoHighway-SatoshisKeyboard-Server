import { z } from 'zod';

export const verifyRequestSchema = z.object({
  body: z.object({
    email: z.string().email(),
  }),
});

export const confirmVerificationSchema = z.object({
  body: z.object({
    email: z.string().email(),
    code: z.string().length(6),
  }),
});
