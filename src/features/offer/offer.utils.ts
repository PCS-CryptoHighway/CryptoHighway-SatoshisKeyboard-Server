import { Prisma } from '@prisma/client';
import { HttpError } from '../../core/types/error';

export const isIngame = (c: string) => c === 'USD' || c === 'PCS';
export const isCoin = (c: string) => c === 'USDT' || c === 'PIX';

export async function debitIngameBalance(
  tx: Prisma.TransactionClient,
  userId: string,
  currency: 'USD' | 'PCS',
  amount: Prisma.Decimal | number | string,
) {
  const col = currency === 'USD' ? 'usdBalance' : 'pcsBalance';
  const res = await tx.$queryRaw<{ id: string }[]>`
    UPDATE "Wallet"
    SET "${Prisma.raw(col)}" = "${Prisma.raw(col)}" - ${amount}
    WHERE "userId" = ${userId} AND "${Prisma.raw(col)}" >= ${amount}
    RETURNING "id"
  `;
  if (res.length === 0) {
    throw new HttpError(409, `Insufficient ${currency} balance`);
  }
}

export async function creditIngameBalance(
  tx: Prisma.TransactionClient,
  userId: string,
  currency: 'USD' | 'PCS',
  amount: Prisma.Decimal | number | string,
) {
  const col = currency === 'USD' ? 'usdBalance' : 'pcsBalance';
  const res = await tx.$queryRaw<{ id: string }[]>`
    UPDATE "Wallet"
    SET "${Prisma.raw(col)}" = "${Prisma.raw(col)}" + ${amount}
    WHERE "userId" = ${userId}
    RETURNING "id"
  `;
  if (res.length === 0) {
    throw new HttpError(404, 'Wallet not found for credit');
  }
}
