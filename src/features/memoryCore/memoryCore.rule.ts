import { Prisma } from '@prisma/client';
import { HttpError } from '../../core/types/error';
import { BusinessRule, rulesService } from '../../core/services/rules.service';

export type MemoryCoreOperationCtx = {
  amount: Prisma.Decimal;
  currentBalance?: Prisma.Decimal;
};

export const sufficientBalanceRule: BusinessRule<MemoryCoreOperationCtx> = async ({
  amount,
  currentBalance,
}) => {
  if (currentBalance === undefined) {
    return [true];
  }
  if (currentBalance.lt(amount)) {
    return [
      false,
      new HttpError(
        409,
        `Insufficient USD balance: have ${currentBalance.toString()}, need ${amount.toString()}`,
        undefined,
        'INSUFFICIENT_USD',
      ),
    ];
  }
  return [true];
};

rulesService.register<MemoryCoreOperationCtx>('memoryCore.withdraw', [sufficientBalanceRule]);
