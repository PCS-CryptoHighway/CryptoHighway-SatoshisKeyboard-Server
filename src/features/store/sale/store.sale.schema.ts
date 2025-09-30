import { z } from 'zod';

export const createStoreSaleCommandSchema = z.object({
  sellerId: z.string(),
  buyerId: z.string(),
  storeItemId: z.string(),
});
