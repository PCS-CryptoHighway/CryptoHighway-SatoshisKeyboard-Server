import { z } from 'zod';
import { idParamSchema } from '../../../core/types/schema';
import { Decimal } from '@prisma/client/runtime/library';

/** TopUp oluşturma isteği/komutu şemaları. */
export const createTopUpRequestSchema = z.object({
  body: z.object({
    storeProductId: z.string().min(1, 'storeProductId is required'),
    currency: z
      .string({ required_error: 'currency is required' })
      .length(3, 'currency must be a 3-character code'),
    amount: z
      .string({ required_error: 'amount is required' })
      .min(1, 'amount cannot be empty')
      .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
        message: 'amount must be a string representing a positive number',
      }),
  }),
});

export const createTopUpCommandSchema = createTopUpRequestSchema.shape.body.transform(data => ({
  ...data,
  amount: new Decimal(data.amount),
}));

/** TopUp güncelleme isteği/komutu şemaları. */
export const updateTopUpRequestSchema = z.object({
  body: z.object({
    currency: z.string().length(3, 'currency must be a 3-character code').optional(),
    amount: z
      .string()
      .min(1)
      .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
        message: 'amount must be a string representing a positive number',
      })
      .optional(),
  }),
  params: idParamSchema.shape.params,
});

export const updateTopUpCommandSchema = z
  .object({
    id: z.string().min(1, 'id is required'),
    ...updateTopUpRequestSchema.shape.body.shape,
  })
  .transform(data => ({
    ...data,
    amount: data.amount ? new Decimal(data.amount) : undefined,
  }));

export const deleteTopUpRequestSchema = idParamSchema;
export const getTopUpRequestSchema = idParamSchema;
