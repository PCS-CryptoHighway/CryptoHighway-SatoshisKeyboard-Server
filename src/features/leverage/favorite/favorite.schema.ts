import z from 'zod';

export const addFavoriteCoinRequestSchema = z.object({
  body: z
    .object({
      coin: z.string().min(1, 'Coin is required'),
    })
    .strict(),
});

export const addFavoriteCoinCommandSchema = z
  .object({
    coin: z
      .string()
      .min(1, 'Coin is required')
      .transform(val => val.trim().toUpperCase()),
    userId: z.string().min(1, 'User ID is required'),
  })
  .strict();
