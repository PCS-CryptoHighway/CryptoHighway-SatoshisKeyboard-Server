import { OrderSource, WalletPool } from '@prisma/client';

/**
 * Returns the wallet pool for a given order source.
 * Pool system simplified — all operations use MAIN pool.
 * @param _source - Order source (ignored, always returns MAIN)
 */
export const getPoolByOrderSource = (_source: OrderSource): WalletPool => 'MAIN';
