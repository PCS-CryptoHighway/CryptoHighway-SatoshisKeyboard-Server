import { z } from 'zod';
import { PaymentProvider } from '@prisma/client';

export const purchaseSubscriptionRequestSchema = z.object({
  body: z.object({
    storeProductId: z.string().min(1, 'Store product ID is required'),
    receipt: z.string().min(1, 'Receipt is required'),
    provider: z.nativeEnum(PaymentProvider),
  }),
});

