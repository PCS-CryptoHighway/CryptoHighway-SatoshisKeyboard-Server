import { MemoryCorePool } from '@prisma/client';

/** Tüm havuz türleri (iterasyon için). */
export const ALL_POOLS: MemoryCorePool[] = ['MAIN', 'ACTIVITY', 'TERMINAL', 'MARKET'];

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
    `${appName} MemoryCore Link`,
    `User: ${userId}`,
    `MemoryCore: ${publicKey}`,
    `Nonce: ${nonce}`,
    `IssuedAt: ${issuedAt.toISOString()}`,
    `ExpiresAt: ${expiresAt.toISOString()}`,
  ].join('\n');
}
