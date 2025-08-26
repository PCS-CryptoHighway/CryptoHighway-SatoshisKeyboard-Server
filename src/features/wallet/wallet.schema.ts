import { z } from 'zod';
import { idParamSchema } from '../../core/types/schema';

/** Cüzdan oluşturma isteği/komutu şemaları. */
export const createWalletRequestSchema = z.object({
  body: z
    .object({
      solanaWalletAddress: z
        .string()
        .min(1, 'Solana wallet address is required.')
        .regex(/^([1-9A-HJ-NP-Za-km-z]{32,44})$/, 'Invalid Solana address.')
        .optional(),
    })
    .optional(),
});

export const createWalletCommandSchema = z.object({
  userId: z.string().min(1, 'User ID is required.'),
  usdBalance: z.number().default(0),
  pcsBalance: z.number().default(0),
  solanaWalletAddress: z
    .string()
    .min(1, 'Solana wallet address is required.')
    .regex(/^([1-9A-HJ-NP-Za-km-z]{32,44})$/, 'Invalid Solana address.')
    .optional(),
});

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
