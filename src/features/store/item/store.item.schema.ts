import { GameCurrency } from '@prisma/client';
import { z } from 'zod';
import { idParamSchema } from '../../../core/types/schema';

export const createStoreItemRequestSchema = z.object({
  body: z.object({
    userItemId: z.string().min(1, 'userItemId is required'),
    currency: z.nativeEnum(GameCurrency),
    price: z.string().refine(val => !isNaN(Number(val)) && Number(val) > 0, {
      message: 'price must be a positive number',
    }),
  }),
});

export const createStoreItemCommandSchema = z.object({
  userItemId: z.string().min(1, 'userItemId is required'),
  sellerId: z.string().min(1, 'sellerId is required'),
  currency: z.nativeEnum(GameCurrency),
  price: z.string().refine(val => !isNaN(Number(val)) && Number(val) > 0, {
    message: 'price must be a positive number',
  }),
});

export const deleteStoreItemRequestSchema = idParamSchema;

export const getStoreItemRequestSchema = idParamSchema;

export const purchaseStoreItemRequestSchema = idParamSchema;
