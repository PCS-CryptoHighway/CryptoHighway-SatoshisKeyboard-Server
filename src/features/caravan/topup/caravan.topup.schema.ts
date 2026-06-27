import { z } from 'zod';
import { idParamSchema } from '../../../core/types/schema';
import { Decimal } from '@prisma/client/runtime/library';

/** TopUp oluşturma isteği/komutu şemaları. */
export const createTopUpRequestSchema = z.object({
  body: z.object({
    storeProductId: z.string().min(1, 'storeProductId is required'),
    currency: z.string({ required_error: 'currency is required' }),
    amount: z
      .string({ required_error: 'amount is required' })
      .min(1, 'amount cannot be empty')
      // FIX (audit): TopUp.amount kolonu Decimal(20,0) (tam sayı). Ondalık girilirse sessizce
      // truncate/round ediliyordu → tam sayı zorunlu (sessiz veri kaybını önler).
      .refine(val => !isNaN(Number(val)) && Number(val) > 0 && Number.isInteger(Number(val)), {
        message: 'amount must be a positive whole number (no decimals)',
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
    currency: z.string().optional(),
    amount: z
      .string()
      .min(1)
      .refine(val => !isNaN(Number(val)) && Number(val) > 0 && Number.isInteger(Number(val)), {
        message: 'amount must be a positive whole number (no decimals)',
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
