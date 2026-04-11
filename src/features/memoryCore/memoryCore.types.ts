import { z } from 'zod';
import {
  fundsReservationCommandSchema,
  moneyCommandSchema,
  transferOneToOneCommandSchema,
  poolTransferCommandSchema,
  setDistributionRequestSchema,
  setMemoryCoreModeRequestSchema,
} from './memoryCore.schema';

/** Fonksiyon parametreleri olarak kullanılacak input tipleri (opsiyonel alanlar korunur). */
export type MoneyCommand = z.input<typeof moneyCommandSchema>;
export type TransferOneToOneCommand = z.input<typeof transferOneToOneCommandSchema>;
export type FundsReservationCommand = z.input<typeof fundsReservationCommandSchema>;
export type PoolTransferCommand = z.input<typeof poolTransferCommandSchema>;
export type SetMemoryCoreModeInput = z.infer<typeof setMemoryCoreModeRequestSchema>['body'];
export type SetDistributionInput = z.infer<typeof setDistributionRequestSchema>['body'];
