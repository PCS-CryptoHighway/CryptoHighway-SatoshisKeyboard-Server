import z from 'zod';

export const createUiLogRequestSchema = z.object({
  body: z
    .object({
      message: z.string().min(1, 'message is required'),
      stack: z.string().optional(),
      url: z.string().optional(),
      userAgent: z.string().optional(),
      appVersion: z.string().optional(),
      locale: z.string().optional(),
      meta: z.record(z.any()).optional(),
      userId: z.string().optional(), // client optionally sends; we don't trust for auth
    })
    .strict(),
});

export const listUiLogQuerySchema = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  limit: z
    .string()
    .optional()
    .transform(v => (v ? Number(v) : undefined))
    .refine(v => v === undefined || (Number.isInteger(v) && v > 0 && v <= 200), 'limit must be 1-200'),
});

export type ListUiLogQuery = z.infer<typeof listUiLogQuerySchema>;

export type CreateUiLogBody = z.infer<typeof createUiLogRequestSchema>['body'];
