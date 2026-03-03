import { z } from 'zod';
import {
  fundsReservationCommandSchema,
  moneyCommandSchema,
  transferOneToOneCommandSchema,
  poolTransferCommandSchema,
  setDistributionRequestSchema,
  setWalletModeRequestSchema,
} from './wallet.schema';

/** Fonksiyon parametreleri olarak kullanılacak input tipleri (opsiyonel alanlar korunur). */
export type MoneyCommand = z.input<typeof moneyCommandSchema>;
export type TransferOneToOneCommand = z.input<typeof transferOneToOneCommandSchema>;
export type FundsReservationCommand = z.input<typeof fundsReservationCommandSchema>;
export type PoolTransferCommand = z.input<typeof poolTransferCommandSchema>;
export type SetWalletModeInput = z.infer<typeof setWalletModeRequestSchema>['body'];
export type SetDistributionInput = z.infer<typeof setDistributionRequestSchema>['body'];
