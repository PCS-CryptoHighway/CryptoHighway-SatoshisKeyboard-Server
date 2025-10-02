import { z } from 'zod';
import { moneyCommandSchema, transferOneToOneCommandSchema } from './wallet.schema';
import { SolanaLinkStatus, SolanaWalletProvider } from '@prisma/client';

export type MoneyCommand = z.infer<typeof moneyCommandSchema>;
export type TransferOneToOneCommand = z.infer<typeof transferOneToOneCommandSchema>;
