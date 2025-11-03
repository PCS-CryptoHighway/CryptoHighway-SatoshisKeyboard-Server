import { z } from 'zod';
import {
  createTopUpCommandSchema,
  createTopUpRequestSchema,
  deleteTopUpRequestSchema,
  getTopUpRequestSchema,
  updateTopUpCommandSchema,
  updateTopUpRequestSchema,
} from './caravan.topup.schema';

export type CreateTopUpRequest = z.infer<typeof createTopUpRequestSchema>;
export type CreateTopUpCommand = z.infer<typeof createTopUpCommandSchema>;

export type UpdateTopUpRequest = z.infer<typeof updateTopUpRequestSchema>;
export type UpdateTopUpCommand = z.infer<typeof updateTopUpCommandSchema>;

export type DeleteTopUpRequest = z.infer<typeof deleteTopUpRequestSchema>;
export type GetTopUpRequest = z.infer<typeof getTopUpRequestSchema>;

export type TopUpModel = {
  id: string;
  currency: string;
  amount: string;
  googleProductId?: string;
  appleProductId?: string;
  defaultPrice?: string;
  defaultPriceCurrency?: string;
};
