import z from 'zod';
import { P2PBaseAsset, P2PQuoteAsset } from '@prisma/client';

const nonNegativeDecimal = z
  .union([z.string(), z.number()])
  .transform(v => v.toString())
  .refine(v => /^\d+(\.\d+)?$/.test(v), 'Value must be a number and not negative')
  .refine(v => Number(v) >= 0, 'Value must be not negative');

export const createP2POfferRequestSchema = z.object({
  body: z.object({
    baseAsset: z.nativeEnum(P2PBaseAsset),
    quoteAsset: z.nativeEnum(P2PQuoteAsset),
    unitPrice: nonNegativeDecimal,
    totalQty: nonNegativeDecimal,
  }),
});

export const createP2POfferCommandSchema = z
  .object({
    ownerId: z.string(),
    baseAsset: z.nativeEnum(P2PBaseAsset),
    quoteAsset: z.nativeEnum(P2PQuoteAsset),
    unitPrice: nonNegativeDecimal,
    totalQty: nonNegativeDecimal,
  })
  .strict();
