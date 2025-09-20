import { z } from 'zod';

/**
 * Route parametrelerinde tekil `id` doğrulaması.
 */
export const idParamSchema = z.object({
  params: z.object({
    id: z.string().min(1, 'ID is required'),
  }),
});

/**
 * Ortak query parametreleri (örn. includes) için temel istek şeması.
 */
export const requestSchema = z.object({
  query: z.object({
    includes: z
      .string()
      .optional()
      .transform(val =>
        val
          ? val
              .split(',')
              .map(x => x.trim())
              .filter(Boolean)
          : [],
      ),
  }),
});

const singleQueryStringSchema = z
  .string()
  .refine(val => /^([a-zA-Z0-9_.]+)==(.+)$/.test(val), {
    message: "Query must be in 'field==value' format.",
  });

// Liste için genişleten schema
export const listItemRequestSchema = requestSchema.extend({
  query: requestSchema.shape.query.extend({
    page: z
      .string()
      .optional()
      .transform(val => (val ? parseInt(val, 10) : undefined))
      .refine(val => val === undefined || (Number.isInteger(val) && val > 0), {
        message: 'Page must be a positive integer.',
      }),

    size: z
      .string()
      .optional()
      .transform(val => (val ? parseInt(val, 10) : 20)) // default 20
      .refine(v => Number.isInteger(v) && v > 0 && v <= 100, {
        message: 'Size must be between 1 and 100.',
      }),

    cursor: z
      .string()
      .optional()
      .transform(v => (v && v.trim() !== '' ? v.trim() : undefined)),

    limit: z
      .string()
      .optional()
      .transform(v => (v ? parseInt(v, 10) : 20)) // default 20
      .refine(v => Number.isInteger(v) && v > 0 && v <= 100, {
        message: 'Limit must be between 1 and 100.',
      }),

    search: z.string().optional(),
    sort: z
      .string()
      .optional()
      .refine(
        val => {
          if (!val) return true;
          const sortParts = val.split(',');
          const partRegex = /^\w+:(asc|desc)$/i;
          return sortParts.every(part => partRegex.test(part.trim()));
        },
        {
          message: "Sort parametresi 'alanAdi:asc' veya 'alanAdi:desc' formatında olmalıdır.",
        },
      ),

    query: z.union([singleQueryStringSchema, z.array(singleQueryStringSchema)]).optional(),
  }),
});

export type RequestModel = z.infer<typeof requestSchema>;
export type ListItemRequest = z.infer<typeof listItemRequestSchema>;
