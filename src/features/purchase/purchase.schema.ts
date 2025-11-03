import { z } from 'zod';
import { PaymentProvider, PurchaseType } from '@prisma/client';

export const createPurchaseRequestSchema = z.object({
  body: z.object({
    provider: z.nativeEnum(PaymentProvider),
    type: z.nativeEnum(PurchaseType),
    storeProductId: z.string(),
    itemId: z.string().optional(),
    topupId: z.string().optional(),
    receipt: z.string(),
  }),
});

export const createPurhaseCommandSchema = z.object({
  userId: z.string(),
  provider: z.nativeEnum(PaymentProvider),
  type: z.nativeEnum(PurchaseType),
  storeProductId: z.string(),
  itemId: z.string().optional(),
  topupId: z.string().optional(),
  receipt: z.string(),
});
