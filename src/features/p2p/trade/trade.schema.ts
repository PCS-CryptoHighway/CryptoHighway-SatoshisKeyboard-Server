import z from 'zod';
import { P2PFlowKind } from '@prisma/client';
import { P2PBaseAsset } from '@prisma/client';
import { P2PQuoteAsset } from '@prisma/client';

const nonNegativeDecimal = z
  .union([z.string(), z.number()])
  .transform(v => v.toString())
  .refine(v => /^\d+(\.\d+)?$/.test(v), 'Value must be a number and not negative')
  .refine(v => Number(v) >= 0, 'Value must be not negative');

export const createP2PTradeRequestSchema = z.object({
  body: z.object({
    qty: nonNegativeDecimal,
    offerId: z.string().min(1, 'Offer ID is required'),
  }),
});

export const createP2PTradeCommandSchema = z.object({
  offerId: z.string().min(1, 'Offer ID is required'),
  buyerId: z.string(),
  qty: nonNegativeDecimal,
});

export type CreateP2PTradeCommand = z.infer<typeof createP2PTradeCommandSchema>;
