import { z } from 'zod';
import {
  updateWalletRequestSchema,
  updateWalletCommandSchema,
  deleteWalletRequestSchema,
  getWalletRequestSchema,
  moneyCommandSchema,
} from './wallet.schema';

export type UpdateWalletRequest = z.infer<typeof updateWalletRequestSchema>;
export type UpdateWalletCommand = z.infer<typeof updateWalletCommandSchema>;

export type DeleteWalletRequest = z.infer<typeof deleteWalletRequestSchema>;
export type GetWalletRequest = z.infer<typeof getWalletRequestSchema>;

export type MoneyCommand = z.infer<typeof moneyCommandSchema>;
