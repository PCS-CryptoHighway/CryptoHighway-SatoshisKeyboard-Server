import { GameCurrency } from '@prisma/client';
import { HttpError } from '../../core/types/error';

export function fieldFor(currency: GameCurrency) {
  if (currency === 'USD') return 'usdBalance' as const;
  if (currency === 'PCS') return 'pcsBalance' as const;
  throw new HttpError(400, `Unsupported currency: ${currency}`);
}
