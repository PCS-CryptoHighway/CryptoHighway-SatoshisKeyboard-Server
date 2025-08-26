import z from 'zod';
import {
  changeOfferStatusCommandSchema,
  createOfferCommandSchema,
  createOfferRequestSchema,
  deleteOfferRequestSchema,
  getOfferRequestSchema,
} from './offer.schema';
import { Currency, OfferStatus } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';

export type CreateOfferRequest = z.infer<typeof createOfferRequestSchema>;
export type CreateOfferCommand = z.infer<typeof createOfferCommandSchema>;
export type ChangeOfferStatusCommand = z.infer<typeof changeOfferStatusCommandSchema>;

export type DeleteOfferRequest = z.infer<typeof deleteOfferRequestSchema>;
export type GetOfferRequest = z.infer<typeof getOfferRequestSchema>;

export interface OfferEntity {
  id?: string;
  makerId: string;
  fromCurrency: Currency;
  fromAmount: Decimal;
  toCurrency: Currency;
  toAmount: Decimal;
  status: OfferStatus;
  createdAt?: Date;
  updatedAt?: Date;
}
