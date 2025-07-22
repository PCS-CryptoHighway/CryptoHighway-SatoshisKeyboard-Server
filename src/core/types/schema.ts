import { z } from 'zod';

export const idParamSchema = z.object({
  params: z.object({
    id: z.string().min(1, 'ID is required'),
  }),
});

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

// Liste için genişleten schema
export const listItemRequestSchema = requestSchema.extend({
  query: requestSchema.shape.query.extend({
    page: z
      .string()
      .optional()
      .transform(val => (val ? parseInt(val) : 1))
      .refine(val => Number.isInteger(val) && val > 0, {
        message: 'Page must be a positive integer.',
      }),
    size: z
      .string()
      .optional()
      .transform(val => (val ? parseInt(val) : 10))
      .refine(val => Number.isInteger(val) && val > 0 && val <= 100, {
        message: 'Size must be between 1 and 100.',
      }),
    search: z.string().optional(),
    sort: z
      .string()
      .optional()
      .refine(val => !val || /^(\((\w+)\)\s*)?(asc|desc)$/i.test(val), {
        message: "Sort must be 'asc', 'desc', or '(field) asc/desc'.",
      }),
    query: z
      .string()
      .optional()
      .refine(val => !val || /^([a-zA-Z0-9_]+)==(.+)$/.test(val), {
        message: "Query must be in 'field==value' format.",
      }),
  }),
});

export type RequestModel = z.infer<typeof requestSchema>;
export type ListItemRequest = z.infer<typeof listItemRequestSchema>;

export interface PageResult<T> {
  data: T[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}
