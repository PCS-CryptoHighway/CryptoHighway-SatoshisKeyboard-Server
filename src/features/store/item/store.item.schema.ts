import { GameCurrency, Prisma } from '@prisma/client';
import { z } from 'zod';
import { idParamSchema } from '../../../core/types/schema';

export const createStoreItemRequestSchema = z.object({
  body: z.object({
    userItemId: z.string().min(1, 'userItemId is required'),
    currency: z.nativeEnum(GameCurrency),
    price: z.string().refine(val => !isNaN(Number(val)) && Number(val) > 0, {
      message: 'price must be a positive number',
    }),
    quantity: z.number().min(1, 'quantity must be a positive number'),
    note: z.string().optional(),
  }),
});

export const createStoreItemCommandSchema = z.object({
  userItemId: z.string().min(1, 'userItemId is required'),
  sellerId: z.string().min(1, 'sellerId is required'),
  currency: z.nativeEnum(GameCurrency),
  price: z.string().refine(val => !isNaN(Number(val)) && Number(val) > 0, {
    message: 'price must be a positive number',
  }),
  quantity: z.number().min(1, 'quantity must be a positive number'),
  note: z.string().optional(),
});

export const deleteStoreItemRequestSchema = idParamSchema;

export const getStoreItemRequestSchema = idParamSchema;

export const purchaseStoreItemRequestSchema = idParamSchema;

export const bidStoreItemRequestSchema = idParamSchema.extend({
  body: z.object({
    bid: z.string().refine(val => !isNaN(Number(val)) && Number(val) > 0, {
      message: 'bid must be a positive number',
    }),
    note: z.string().optional(),
  }),
});

export const bidStoreItemCommandSchema = z.object({
  storeItemId: z.string().min(1, 'storeItemId is required'),
  bidderId: z.string().min(1, 'bidderId is required'),
  bid: z
    .string()
    .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
      message: 'bid must be a positive number',
    })
    .transform(val => new Prisma.Decimal(val)),
  note: z.string().optional(),
});
