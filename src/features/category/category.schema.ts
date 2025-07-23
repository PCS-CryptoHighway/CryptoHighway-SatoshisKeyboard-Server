import { z } from 'zod';
import { idParamSchema } from '../../core/types/schema';

export const createCategoryRequestSchema = z.object({
  body: z.object({
    name: z.string().min(1, 'Name is required.'),
  }),
});

export const createCategoryCommandSchema = z.object({
  name: z.string().min(1, 'Name is required.'),
});

export const updateCategoryRequestSchema = z.object({
  body: z
    .object({
      name: z.string().min(1, 'Name is required.').optional(),
    })
    .strict(),
  params: idParamSchema.shape.params,
});

export const updateCategoryCommandSchema = z.object({
  id: z.string().min(1, 'ID is required.'),
  name: z.string().min(1, 'Name is required.').optional(),
});

export const deleteCategoryRequestSchema = idParamSchema;

export const getCategoryRequestSchema = idParamSchema;
