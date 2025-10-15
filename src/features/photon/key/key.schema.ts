import z from 'zod';

export const createApiKeyRequestSchema = z.object({
  body: z.object({
    name: z.string(),
    scopes: z.array(z.string()),
    owner: z.string(),
    expiresAt: z.coerce.date().optional(),
    rateLimitPerMin: z.number().optional(),
    metadata: z.record(z.string(), z.any()).optional(),
  }),
});

export const createApiKeyCommandSchema = z.object({
  name: z.string(),
  scopes: z.array(z.string()),
  owner: z.string(),
  expiresAt: z.date().optional(),
  rateLimitPerMin: z.number().optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});
