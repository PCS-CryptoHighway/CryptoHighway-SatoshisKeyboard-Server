import { z } from 'zod';
import { Prisma, SolanaWalletProvider, WalletPool } from '@prisma/client';

const base58Regex = /^[1-9A-HJ-NP-Za-km-z]+$/;

export const createSolanaChallengeRequestSchema = z.object({
  body: z.object({
    publicKey: z.string().min(1, 'public key is required'),
  }),
});

export const createSolanaChallengeCommandSchema = z.object({
  userId: z.string().min(1, 'user id is required'),
  publicKey: z.string().min(1, 'public key is required'),
});

export const linkSolanaWalletRequestSchema = z.object({
  body: z.object({
    challengeId: z.string().uuid(),
    publicKey: z.string().regex(base58Regex, 'public key must be a valid base58 string'),
    signature: z.string().min(32), // base64 string
    provider: z.nativeEnum(SolanaWalletProvider).optional(),
  }),
});

export const linkSolanaWalletCommandSchema = z.object({
  userId: z.string().min(1),
  challengeId: z.string().uuid(),
  publicKey: z.string().regex(base58Regex, 'public key must be a valid base58 string'),
  signature: z.string().min(32),
  provider: z.nativeEnum(SolanaWalletProvider).optional(),
});

const decimalOrNumber = z
  .union([
    z.number().positive('amount must be greater than 0'),
    z.instanceof(Prisma.Decimal).refine(d => d.greaterThan(0), 'amount must be greater than 0'),
  ])
  .transform(v => (v instanceof Prisma.Decimal ? v : new Prisma.Decimal(v)));

/** Para çekme / yatırma komutu. currency kaldırıldı — cüzdan artık sadece USD tutuyor. */
export const moneyCommandSchema = z.object({
  userId: z.string().min(1, 'user id is required'),
  amount: decimalOrNumber,
  source: z.enum(['BALANCE', 'RESERVED']).optional().default('BALANCE'),
  pool: z.nativeEnum(WalletPool).optional().default('MAIN'),
});

export const transferOneToOneCommandSchema = z.object({
  fromUserId: z.string().min(1, 'from user id is required'),
  toUserId: z.string().min(1, 'to user id is required'),
  amount: decimalOrNumber,
  source: z.enum(['BALANCE', 'RESERVED']).optional().default('BALANCE'),
});

export const fundsReservationCommandSchema = z.object({
  userId: z.string().min(1, 'user id is required'),
  amount: decimalOrNumber,
  pool: z.nativeEnum(WalletPool).optional().default('MAIN'),
});

/** Schema: Havuzlar arası transfer (yalnızca ISOLATED modda) */
export const poolTransferCommandSchema = z.object({
  userId: z.string().min(1, 'user id is required'),
  amount: decimalOrNumber,
  fromPool: z.nativeEnum(WalletPool),
  toPool: z.nativeEnum(WalletPool),
});

/** Schema: Cüzdan modunu değiştir */
export const setWalletModeRequestSchema = z.object({
  body: z.object({
    mode: z.enum(['CROSS', 'ISOLATED']),
    distributionType: z.enum(['MANUAL', 'AUTOMATIC']).optional(),
  }),
});

/** Schema: Otomatik dağıtım yüzdeleri */
export const setDistributionRequestSchema = z.object({
  body: z.object({
    distributions: z
      .array(
        z.object({
          pool: z.nativeEnum(WalletPool),
          percentage: z.number().int().min(0).max(100),
        }),
      )
      .refine(
        arr => {
          const total = arr.reduce((sum, d) => sum + d.percentage, 0);
          return total === 100;
        },
        { message: 'Distribution percentages must sum to 100' },
      ),
  }),
});

/** Schema: Havuzlar arası manuel transfer */
export const poolTransferRequestSchema = z.object({
  body: z.object({
    amount: decimalOrNumber,
    fromPool: z.nativeEnum(WalletPool),
    toPool: z.nativeEnum(WalletPool),
  }),
});

/** Schema: Barbell Strategy Mode toggle */
export const setStrategyModeRequestSchema = z.object({
  body: z.object({
    mode: z.enum(['BARBELL', 'SIGNAL_FOLLOW'], {
      required_error: 'mode is required',
      invalid_type_error: 'mode must be BARBELL or SIGNAL_FOLLOW',
    }),
  }),
});
