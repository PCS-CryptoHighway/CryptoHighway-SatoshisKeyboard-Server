import { z } from 'zod';
import { idParamSchema } from '../../core/types/schema';
import { GameCurrency, Prisma } from '@prisma/client';

/** Cüzdan güncelleme isteği/komutu şemaları. */
export const updateWalletRequestSchema = z.object({
  body: z
    .object({
      solanaWalletAddress: z
        .string()
        .min(1, 'Solana wallet address is required.')
        .regex(/^([1-9A-HJ-NP-Za-km-z]{32,44})$/, 'Invalid Solana address.')
        .optional(),
    })
    .strict(),
  params: idParamSchema.shape.params,
});

export const updateWalletCommandSchema = z.object({
  id: z.string().min(1, 'ID is required.'),
  solanaWalletAddress: z
    .string()
    .regex(/^([1-9A-HJ-NP-Za-km-z]{32,44})$/, 'Invalid Solana address.')
    .optional(),
});

export const deleteWalletRequestSchema = idParamSchema;
export const getWalletRequestSchema = idParamSchema;

const decimalOrNumber = z
  .union([
    z.number().positive('amount must be greater than 0'),
    z.instanceof(Prisma.Decimal).refine(d => d.greaterThan(0), 'amount must be greater than 0'),
  ])
  .transform(v => (v instanceof Prisma.Decimal ? v : new Prisma.Decimal(v)));

export const moneyCommandSchema = z.object({
  userId: z.string().min(1, 'user id is required'),
  currency: z.nativeEnum(GameCurrency),
  amount: decimalOrNumber, // <— burada
});

export const transferOneToOneCommandSchema = z.object({
  fromUserId: z.string().min(1, 'from user id is required'),
  toUserId: z.string().min(1, 'to user id is required'),
  currency: z.nativeEnum(GameCurrency),
  amount: decimalOrNumber, // <— burada
});
