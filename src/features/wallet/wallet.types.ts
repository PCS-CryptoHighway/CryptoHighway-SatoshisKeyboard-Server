import { z } from 'zod';
import {
  createWalletRequestSchema,
  createWalletCommandSchema,
  updateWalletRequestSchema,
  updateWalletCommandSchema,
  deleteWalletRequestSchema,
  getWalletRequestSchema,
} from './wallet.schema';

export type CreateWalletRequest = z.infer<typeof createWalletRequestSchema>;
export type CreateWalletCommand = z.infer<typeof createWalletCommandSchema>;

export type UpdateWalletRequest = z.infer<typeof updateWalletRequestSchema>;
export type UpdateWalletCommand = z.infer<typeof updateWalletCommandSchema>;

export type DeleteWalletRequest = z.infer<typeof deleteWalletRequestSchema>;
export type GetWalletRequest = z.infer<typeof getWalletRequestSchema>;
