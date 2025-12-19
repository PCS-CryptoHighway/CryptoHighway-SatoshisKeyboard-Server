import { z } from 'zod';
import { idParamSchema } from '../../core/types/schema';

/** Item oluşturma isteği şeması. */
export const createItemRequestSchema = z.object({
  body: z.object({
    name: z.string().min(1, 'Name is required.'),
    description: z.string().min(1, 'Description is required'),
    status: z.enum(['ACTIVE', 'INACTIVE']),
    imageUrl: z.string().url('Image URL must be a valid URL.'),
    itemCode: z.string().min(1, 'Item code is required'),
    gameId: z.string().optional(),
    categoryId: z.string().optional(),
    metadata: z.record(z.string(), z.any()).optional(),
    consumable: z.boolean().optional(),
  }),
});

/** Item oluşturma komutu şeması. */
export const createItemCommandSchema = z.object({
  name: z.string().min(1, 'Name is required.'),
  description: z.string().min(1, 'Description is required'),
  status: z.enum(['ACTIVE', 'INACTIVE']),
  imageUrl: z.string().url('Image URL must be a valid URL.'),
  itemCode: z.string().min(1, 'Item code is required'),
  gameId: z.string().optional(),
  categoryId: z.string().optional(),
  metadata: z.record(z.string(), z.any()).optional(),
  consumable: z.boolean().optional(),
});

/** Item güncelleme isteği şeması. */
export const updateItemRequestSchema = z.object({
  body: z
    .object({
      name: z.string().min(1, 'Name is cannot blank.').optional(),
      description: z.string().min(1, 'Description is required'),
      status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
      imageUrl: z.string().url('Image URL must be a valid URL.').optional(),
      gameId: z.string().optional(),
      categoryId: z.string().optional(),
      metadata: z.record(z.string(), z.any()).optional(),
      consumable: z.boolean().optional(),
    })
    .strict(),
  params: idParamSchema.shape.params,
});

/** Item güncelleme komutu şeması. */
export const updateItemCommandSchema = z.object({
  id: z.string().min(1, 'ID is required'),
  name: z.string().min(1, 'Name can not blank.').optional(),
  description: z.string().min(1, 'Description can not blank').optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  imageUrl: z.string().url('Image URL must be a valid URL.').optional(),
  gameId: z.string().optional(),
  categoryId: z.string().optional(),
  metadata: z.record(z.string(), z.any()).optional(),
  consumable: z.boolean().optional(),
});

export const deleteItemRequestSchema = idParamSchema;

export const getItemRequestSchema = idParamSchema;
