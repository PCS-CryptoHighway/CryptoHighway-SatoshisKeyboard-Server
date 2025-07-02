import { z } from 'zod';

export const createUserSchema = z.object({
  body: z.object({
    provider: z.enum(['GOOGLE', 'FACEBOOK', 'EMAIL']),
    platform: z.enum(['IOS', 'ANDROID']),
  }),
});
