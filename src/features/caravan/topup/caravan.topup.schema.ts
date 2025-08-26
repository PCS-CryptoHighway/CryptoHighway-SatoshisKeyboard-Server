import { z } from 'zod';
import { idParamSchema } from '../../../core/types/schema';
import { Decimal } from '@prisma/client/runtime/library';

/** TopUp oluşturma isteği/komutu şemaları. */
export const createTopUpRequestSchema = z.object({
  body: z.object({
    storeProductId: z.string().min(1, 'Store Product Id is required'),
    toCurrency: z
      .string({ required_error: 'toCurrency is required' })
      .length(3, 'toCurrency must be a 3-character code'),
    toAmount: z
      .string({ required_error: 'toAmount is required' })
      .min(1, 'toAmount cannot be empty')
      .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
        message: 'toAmount must be a string representing a positive number',
      }),
  }),
});

export const createTopUpCommandSchema = createTopUpRequestSchema.shape.body.transform(data => ({
  ...data,
  toAmount: new Decimal(data.toAmount),
}));

/** TopUp güncelleme isteği/komutu şemaları. */
export const updateTopUpRequestSchema = z.object({
  body: z.object({
    storeProductId: z.string().min(1, 'StoreProduct is required'),
    toCurrency: z.string().length(3, 'toCurrency must be a 3-character code').optional(),
    toAmount: z
      .string()
      .min(1)
      .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
        message: 'toAmount must be a string representing a positive number',
      })
      .optional(),
  }),
  params: idParamSchema.shape.params,
});

export const updateTopUpCommandSchema = z
  .object({
    id: z.string().uuid(),
    ...updateTopUpRequestSchema.shape.body.shape,
  })
  .transform(data => ({
    ...data,
    toAmount: data.toAmount ? new Decimal(data.toAmount) : undefined,
  }));

export const deleteTopUpRequestSchema = idParamSchema;
export const getTopUpRequestSchema = idParamSchema;
