import { GameCurrency } from '@prisma/client';
import { HttpError } from '../../core/types/error';

export function balanceField(currency: GameCurrency) {
  if (currency === 'USD') return 'usdBalance' as const;
  if (currency === 'GOLD') return 'goldBalance' as const;
  if (currency === 'PCS') return 'pcsBalance' as const;
  throw new HttpError(400, `Unsupported currency: ${currency}`);
}

export function reservedField(currency: GameCurrency) {
  if (currency === 'USD') return 'usdReserved' as const;
  if (currency === 'GOLD') return 'goldReserved' as const;
  if (currency === 'PCS') return 'pcsReserved' as const;
  throw new HttpError(400, `Unsupported currency: ${currency}`);
}

export function buildChallengeMessage(args: {
  appName: string;
  userId: string;
  publicKey: string;
  nonce: string;
  issuedAt: Date;
  expiresAt: Date;
}) {
  const { appName, userId, publicKey, nonce, issuedAt, expiresAt } = args;
  return [
    `${appName} Wallet Link`,
    `User: ${userId}`,
    `Wallet: ${publicKey}`,
    `Nonce: ${nonce}`,
    `IssuedAt: ${issuedAt.toISOString()}`,
    `ExpiresAt: ${expiresAt.toISOString()}`,
  ].join('\n');
}
