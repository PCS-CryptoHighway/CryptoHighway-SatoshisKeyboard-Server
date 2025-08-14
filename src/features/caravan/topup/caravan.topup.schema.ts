import { z } from 'zod';
import { idParamSchema } from '../../../core/types/schema';
import { Decimal } from '@prisma/client/runtime/library';

export const createTopUpRequestSchema = z.object({
  body: z.object({
    fiatAmount: z
      .string({ required_error: 'fiatAmount is required' })
      .min(1, 'fiatAmount cannot be empty')
      .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
        message: 'fiatAmount must be a string representing a positive number',
      }),
    fiatCurrency: z
      .string({ required_error: 'fiatCurrency is required' })
      .length(3, 'fiatCurrency must be a 3-character code'),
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
  fiatAmount: new Decimal(data.fiatAmount),
  toAmount: new Decimal(data.toAmount),
}));

export const updateTopUpRequestSchema = z.object({
  body: z.object({
    fiatAmount: z
      .string()
      .min(1)
      .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
        message: 'fiatAmount must be a string representing a positive number',
      })
      .optional(),
    fiatCurrency: z.string().length(3, 'fiatCurrency must be a 3-character code').optional(),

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
    fiatAmount: data.fiatAmount ? new Decimal(data.fiatAmount) : undefined,
    toAmount: data.toAmount ? new Decimal(data.toAmount) : undefined,
  }));

export const deleteTopUpRequestSchema = idParamSchema;
export const getTopUpRequestSchema = idParamSchema;
