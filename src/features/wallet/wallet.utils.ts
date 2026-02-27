import { WalletPool } from '@prisma/client';

/** Tüm havuz türleri (iterasyon için). */
export const ALL_POOLS: WalletPool[] = ['MAIN', 'ACTIVITY', 'TERMINAL', 'MARKET'];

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
