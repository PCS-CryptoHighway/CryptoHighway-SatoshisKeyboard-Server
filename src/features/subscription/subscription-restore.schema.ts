import { z } from 'zod';

export const restoreSubscriptionRequestSchema = z.object({
  body: z.object({
    purchaseToken: z.string().min(1, 'Purchase token is required'),
    productId: z.string().min(1, 'Product ID is required'),
  }),
});
