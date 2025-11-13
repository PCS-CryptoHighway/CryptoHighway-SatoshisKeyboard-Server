import { z } from 'zod';
import {
  fundsReservationCommandSchema,
  moneyCommandSchema,
  transferOneToOneCommandSchema,
} from './wallet.schema';

export type MoneyCommand = z.infer<typeof moneyCommandSchema>;
export type TransferOneToOneCommand = z.infer<typeof transferOneToOneCommandSchema>;
export type FundsReservationCommand = z.infer<typeof fundsReservationCommandSchema>;
