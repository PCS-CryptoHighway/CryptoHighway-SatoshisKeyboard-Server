import { z } from 'zod';
import { idParamSchema } from '../../core/types/schema';

/** Kategori oluşturma isteği şeması. */
export const createCategoryRequestSchema = z.object({
  body: z.object({
    name: z.string().min(1, 'Name is required.'),
  }),
});

/** Kategori oluşturma komutu şeması. */
export const createCategoryCommandSchema = z.object({
  name: z.string().min(1, 'Name is required.'),
});

/** Kategori güncelleme isteği şeması. */
export const updateCategoryRequestSchema = z.object({
  body: z
    .object({
      name: z.string().min(1, 'Name is required.').optional(),
    })
    .strict(),
  params: idParamSchema.shape.params,
});

/** Kategori güncelleme komutu şeması. */
export const updateCategoryCommandSchema = z.object({
  id: z.string().min(1, 'ID is required.'),
  name: z.string().min(1, 'Name is required.').optional(),
});

export const deleteCategoryRequestSchema = idParamSchema;

export const getCategoryRequestSchema = idParamSchema;
