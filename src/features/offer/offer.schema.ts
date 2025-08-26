import { Currency, OfferStatus } from '@prisma/client';
import { z } from 'zod';
import { idParamSchema } from '../../core/types/schema';

/** Teklif oluşturma isteği/komutu şemaları. */
export const createOfferRequestSchema = z.object({
  body: z.object({
    fromCurrency: z.nativeEnum(Currency),
    fromAmount: z.string().refine(val => !isNaN(Number(val)) && Number(val) > 0, {
      message: 'fromAmount must be a positive number',
    }),
    toCurrency: z.nativeEnum(Currency),
    toAmount: z.string().refine(val => !isNaN(Number(val)) && Number(val) > 0, {
      message: 'toAmount must be a positive number',
    }),
  }),
});

export const createOfferCommandSchema = z.object({
  makerId: z.string(),
  fromCurrency: z.nativeEnum(Currency),
  fromAmount: z.coerce.number().positive(),
  toCurrency: z.nativeEnum(Currency),
  toAmount: z.coerce.number().positive(),
});

export const changeOfferStatusCommandSchema = z.object({
  id: z.string().min(1, 'id is required'),
  status: z.nativeEnum(OfferStatus),
});

export const deleteOfferRequestSchema = idParamSchema;

export const getOfferRequestSchema = idParamSchema;
