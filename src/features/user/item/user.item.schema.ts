import z from 'zod';

export const reserveItemCommandSchema = z.object({
  userItemId: z.string().min(1, 'userItemId is required'),
  storeItemId: z.string().min(1, 'storeItemId is required'),
  quantity: z.number().int().positive(),
});

export const transferItemCommandSchema = z.object({
  fromUserItemId: z.string().min(1, 'userItemId is required'),
  toUserId: z.string().min(1, 'toUserId is required'),
  itemId: z.string().min(1, 'itemId is required'),
  quantity: z.number().int().positive(),
});
