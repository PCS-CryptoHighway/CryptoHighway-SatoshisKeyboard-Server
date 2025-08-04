import { z } from 'zod';
import { idParamSchema } from '../../core/types/schema';

export const createWalletRequestSchema = z.object({
  body: z.object({
    solana_wallet_address: z
      .string()
      .min(1, 'Solana wallet address is required.')
      .regex(/^([1-9A-HJ-NP-Za-km-z]{32,44})$/, 'Invalid Solana address.')
      .optional(),
  }),
});

export const createWalletCommandSchema = z.object({
  userId: z.string().min(1, 'User ID is required.'),
  usdBalance: z.number().default(0),
  pcsBalance: z.number().default(0),
  solana_wallet_address: z
    .string()
    .min(1, 'Solana wallet address is required.')
    .regex(/^([1-9A-HJ-NP-Za-km-z]{32,44})$/, 'Invalid Solana address.')
    .optional(),
});

export const updateWalletRequestSchema = z.object({
  body: z
    .object({
      solana_wallet_address: z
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
  usdBalance: z.number().optional(),
  pcsBalance: z.number().optional(),
  solana_wallet_address: z
    .string()
    .regex(/^([1-9A-HJ-NP-Za-km-z]{32,44})$/, 'Invalid Solana address.')
    .optional(),
});

export const deleteWalletRequestSchema = idParamSchema;
export const getWalletRequestSchema = idParamSchema;
