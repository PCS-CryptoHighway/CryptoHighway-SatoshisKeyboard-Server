import { z } from 'zod';
import { idParamSchema } from '../../core/types/schema';
import { Currency } from '@prisma/client';

export const createItemRequestSchema = z.object({
  body: z.object({
    name: z.string().min(1, 'Name is required.'),
    description: z.string().min(1, 'Description is required'),
    status: z.enum(['ACTIVE', 'INACTIVE']),
    price: z
      .number({ invalid_type_error: 'PricePCS must be a number.' })
      .positive('Price must be positive.'),
    currency: z.enum(Object.values(Currency) as [string, ...string[]]),
    image_url: z.string().url('Image URL must be a valid URL.'),
    item_code: z.string().regex(/^[A-Z]{3}_\d{3}$/, 'Item code must match the AAA_111 format.'),
    gameId: z.string().uuid('gameId must be a valid UUID.'),
    categoryId: z.string().uuid('gameId must be a valid UUID.'),
  }),
});

export const createItemCommandSchema = z.object({
  name: z.string().min(1, 'Name is required.'),
  description: z.string().min(1, 'Description is required'),
  status: z.enum(['ACTIVE', 'INACTIVE']),
  price: z
    .number({ invalid_type_error: 'PricePCS must be a number.' })
    .positive('Price must be positive.'),
  currency: z.enum(Object.values(Currency) as [string, ...string[]]),
  image_url: z.string().url('Image URL must be a valid URL.'),
  item_code: z.string().regex(/^[A-Z]{3}_\d{3}$/, 'Item code must match the AAA_111 format.'),
  gameId: z.string().uuid('gameId must be a valid UUID.'),
  categoryId: z.string().uuid('gameId must be a valid UUID.'),
});

export const updateItemRequestSchema = z.object({
  body: z
    .object({
      name: z.string().min(1, 'Name is cannot blank.').optional(),
      description: z.string().min(1, 'Description is required'),
      status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
      price: z
        .number({ invalid_type_error: 'PricePCS must be a number.' })
        .positive('Price must be positive.')
        .optional(),
      currency: z.enum(Object.values(Currency) as [string, ...string[]]).optional(),
      image_url: z.string().url('Image URL must be a valid URL.').optional(),
      gameId: z.string().uuid('gameId must be a valid UUID.').optional(),
      categoryId: z.string().uuid('gameId must be a valid UUID.').optional(),
    })
    .strict(),
  params: idParamSchema.shape.params,
});

export const updateItemCommandSchema = z.object({
  id: z.string().min(1, 'ID is required'),
  name: z.string().min(1, 'Name can not blank.').optional(),
  description: z.string().min(1, 'Description can not blank').optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  price: z
    .number({ invalid_type_error: 'PricePCS must be a number.' })
    .positive('Price must be positive.')
    .optional(),
  currency: z.enum(Object.values(Currency) as [string, ...string[]]).optional(),
  image_url: z.string().url('Image URL must be a valid URL.').optional(),
  gameId: z.string().uuid('gameId must be a valid UUID.').optional(),
  categoryId: z.string().uuid('gameId must be a valid UUID.').optional(),
});

export const deleteItemRequestSchema = idParamSchema;

export const getItemRequestSchema = idParamSchema;
