import { OrderSource, WalletPool } from '@prisma/client';

export const getPoolByOrderSource = (source: OrderSource): WalletPool => {
  if (source === OrderSource.SIGNAL) {
    return 'ACTIVITY';
  }

  return 'MARKET';
};

