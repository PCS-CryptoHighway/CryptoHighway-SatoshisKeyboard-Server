import { z } from 'zod';

export const appleWebhookSchema = z.object({
  body: z.object({
    signedPayload: z.string().min(1),
  }),
});

export const googleWebhookSchema = z.object({
  body: z.object({
    message: z.object({
      data: z.string().min(1),
      messageId: z.string().optional(),
      publishTime: z.string().optional(),
    }),
    subscription: z.string().optional(),
  }),
});
