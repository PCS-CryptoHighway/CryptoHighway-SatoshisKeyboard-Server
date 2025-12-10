import { Prisma } from '@prisma/client';
import { ErrorCode, HttpError } from '../../core/types/error';
import { BusinessRule, rulesService } from '../../core/services/rules.service';

export type WalletOperationCtx = {
  currency: 'USD' | 'PCS' | 'GOLD';
  amount: Prisma.Decimal; // zaten zod schema ile Decimal’e dönmüş olacak
  currentBalance?: Prisma.Decimal; // withdraw için mevcut bakiye
};

export const sufficientBalanceRule: BusinessRule<WalletOperationCtx> = async ({
  amount,
  currentBalance,
  currency,
}) => {
  if (currentBalance === undefined) {
    return [true];
  }
  if (currentBalance.lt(amount)) {
    const errorCode = currency === 'GOLD' ? 'INSUFFICIENT_GOLD' : 'INSUFFICIENT_USD';
    return [
      false,
      new HttpError(
        409,
        `Insufficient ${currency} balance: have ${currentBalance.toString()}, need ${amount.toString()}`,
        undefined,
        errorCode,
      ),
    ];
  }
  return [true];
};

rulesService.register<WalletOperationCtx>('wallet.withdraw', [sufficientBalanceRule]);
