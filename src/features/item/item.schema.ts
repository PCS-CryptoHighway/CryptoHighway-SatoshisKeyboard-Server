import { z } from 'zod';
import { idParamSchema } from '../../core/types/schema';

export const createItemRequestSchema = z.object({
  body: z.object({
    name: z.string().min(1, 'Name is required.'),
    description: z.string().min(1, 'Description is required'),
    status: z.enum(['ACTIVE', 'INACTIVE']),
    imageUrl: z.string().url('Image URL must be a valid URL.'),
    itemCode: z.string().regex(/^[A-Z]{3}_\d{3}$/, 'Item code must match the AAA_111 format.'),
    gameId: z.string(),
    categoryId: z.string(),
  }),
});

export const createItemCommandSchema = z.object({
  name: z.string().min(1, 'Name is required.'),
  description: z.string().min(1, 'Description is required'),
  status: z.enum(['ACTIVE', 'INACTIVE']),
  imageUrl: z.string().url('Image URL must be a valid URL.'),
  itemCode: z.string().regex(/^[A-Z]{3}_\d{3}$/, 'Item code must match the AAA_111 format.'),
  gameId: z.string(),
  categoryId: z.string(),
});

export const updateItemRequestSchema = z.object({
  body: z
    .object({
      name: z.string().min(1, 'Name is cannot blank.').optional(),
      description: z.string().min(1, 'Description is required'),
      status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
      imageUrl: z.string().url('Image URL must be a valid URL.').optional(),
      gameId: z.string().optional(),
      categoryId: z.string().optional(),
    })
    .strict(),
  params: idParamSchema.shape.params,
});

export const updateItemCommandSchema = z.object({
  id: z.string().min(1, 'ID is required'),
  name: z.string().min(1, 'Name can not blank.').optional(),
  description: z.string().min(1, 'Description can not blank').optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  imageUrl: z.string().url('Image URL must be a valid URL.').optional(),
  gameId: z.string().optional(),
  categoryId: z.string().optional(),
});

export const deleteItemRequestSchema = idParamSchema;

export const getItemRequestSchema = idParamSchema;
