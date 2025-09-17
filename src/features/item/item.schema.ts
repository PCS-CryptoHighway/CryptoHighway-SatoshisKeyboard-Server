import { z } from 'zod';
import { idParamSchema } from '../../core/types/schema';
import { UserItemStatus } from '@prisma/client';

/** Item oluşturma isteği şeması. */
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

/** Item oluşturma komutu şeması. */
export const createItemCommandSchema = z.object({
  name: z.string().min(1, 'Name is required.'),
  description: z.string().min(1, 'Description is required'),
  status: z.enum(['ACTIVE', 'INACTIVE']),
  imageUrl: z.string().url('Image URL must be a valid URL.'),
  itemCode: z.string().regex(/^[A-Z]{3}_\d{3}$/, 'Item code must match the AAA_111 format.'),
  gameId: z.string(),
  categoryId: z.string(),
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
});

export const deleteItemRequestSchema = idParamSchema;

export const getItemRequestSchema = idParamSchema;

export const changeUserItemRequestSchema = z.object({
  params: z.object({
    userId: z.string().min(1, 'userId must be a valid uuid'),
    itemId: z.string().min(1, 'itemId must be a valid uuid'),
  }),
  body: z.object({
    status: z.nativeEnum(UserItemStatus),
  }),
});

export const changeUserItemStatusCommandSchema = z.object({
  userId: z.string().min(1, 'userId must be a valid uuid'),
  itemId: z.string().min(1, 'itemId must be a valid uuid'),
  status: z.nativeEnum(UserItemStatus),
});
