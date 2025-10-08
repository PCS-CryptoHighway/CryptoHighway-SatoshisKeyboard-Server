import { z } from 'zod';
import { GameCurrency, Prisma, SolanaWalletProvider } from '@prisma/client';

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

export const moneyCommandSchema = z.object({
  userId: z.string().min(1, 'user id is required'),
  currency: z.nativeEnum(GameCurrency),
  amount: decimalOrNumber, // <— burada
  source: z.enum(['BALANCE', 'RESERVED']).optional().default('BALANCE'),
});

export const transferOneToOneCommandSchema = z.object({
  fromUserId: z.string().min(1, 'from user id is required'),
  toUserId: z.string().min(1, 'to user id is required'),
  currency: z.nativeEnum(GameCurrency),
  amount: decimalOrNumber, // <— burada
  source: z.enum(['BALANCE', 'RESERVED']).optional().default('BALANCE'),
});

export const fundsReservationCommandSchema = z.object({
  userId: z.string().min(1, 'user id is required'),
  currency: z.nativeEnum(GameCurrency),
  amount: decimalOrNumber,
});
