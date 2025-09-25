import logger from '../../core/config/logger';
import { validate } from '../../utils/validate';
import {
  moneyCommandSchema,
  updateWalletCommandSchema,
  transferOneToOneCommandSchema,
} from './wallet.schema';
import { MoneyCommand, UpdateWalletCommand } from './wallet.types';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import { isValidSolanaAddress } from '../../utils/isValidSolanaAddress';
import { Wallet } from '@prisma/client';
import prisma, { Tx, TxOnly } from '../../core/config/db';
import { ensurePermission } from '../../core/services/permission.service';
import { fieldFor } from './wallet.utils';
import { WalletOperationCtx } from './wallet.rule';
import { rulesService } from '../../core/services/rules.service';
import { TransferOneToOneCommand } from './wallet.types';
import './wallet.rule';

/** Cüzdan oluşturma use-case'i. */
export const createWallet = async (userId: string, db: Tx = prisma) => {
  try {
    logger.debug('wallet.create.start', { userId });
    const existingWallet = await db.wallet.findUnique({
      where: {
        userId,
      },
    });
    if (existingWallet) {
      logger.info('wallet.create.exists', { userId });
      return existingWallet;
    }
    const result = await db.wallet.create({
      data: {
        userId,
        usdBalance: 0,
        pcsBalance: 0,
      },
    });
    logger.info('wallet.create.success', { walletId: result.id, userId: result.userId });
    return result;
  } catch (error) {
    logger.error('wallet.create.failed', { error, userId });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
};

export const updateWallet = async (data: UpdateWalletCommand) => {
  try {
    logger.debug('wallet.update.start', { id: data.id });
    validate(updateWalletCommandSchema, data);
    if (data.solanaWalletAddress && !isValidSolanaAddress(data.solanaWalletAddress))
      throw new HttpError(404, 'Solana address is not valid');
    const { id, ...updateData } = data;
    const result = await prisma.wallet.update({
      where: { id },
      data: {
        ...updateData,
      },
    });
    logger.info('wallet.update.success', { walletId: result.id });
    return result;
  } catch (error) {
    logger.error('wallet.update.failed', { error, id: data?.id });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
};

/** Cüzdan silme use-case'i. */
export const deleteWallet = async (id: string) => {
  try {
    logger.debug('wallet.delete.start', { id });
    const result = await prisma.wallet.delete({ where: { id } });
    logger.info('wallet.delete.success', { walletId: result.id });
  } catch (error) {
    logger.error('wallet.delete.failed', { error, id });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
};

/** Tekil cüzdan sorgusu. */
export const getWallet = async (id: string) => {
  try {
    logger.debug('wallet.get.start', { id });
    const result = await prisma.wallet.findUnique({
      where: { id },
    });
    if (!result) throw new HttpError(404, `Wallet with id: ${id} is not found`);
    return result;
  } catch (error) {
    logger.error('wallet.get.failed', { error, id });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
};

export const getWalletByUserId = async (userId: string) => {
  try {
    logger.debug('wallet.get_by_user.start', { userId });
    const result = await prisma.wallet.findUnique({
      where: { userId },
    });
    if (!result) throw new HttpError(404, `Wallet for user: ${userId} is not found`);
    return result;
  } catch (error) {
    logger.error('wallet.get_by_user.failed', { error, userId });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
};

export async function withDrawFunds(db: TxOnly, cmd: MoneyCommand) {
  try {
    const { amount, userId, currency } = moneyCommandSchema.parse(cmd);
    logger.debug('wallet.withdraw.start', { amount, userId, currency });
    ensurePermission('wallet/WITHDRAW');
    const field = fieldFor(currency);
    const wallet = await lockWalletByUserId(db, userId);
    const currentBalance = wallet[field];
    const [ok, ruleErr] = await rulesService.runRules<WalletOperationCtx>('wallet.withdraw', {
      currency,
      currentBalance,
      amount,
    });
    if (!ok) throw ruleErr;

    const updated = await db.wallet.update({
      where: { id: wallet.id },
      data: { [field]: currentBalance.minus(amount) },
    });

    logger.info('wallet.withdraw.success', {
      userId,
      currency,
      amount: amount.toString(),
      walletId: updated.id,
    });

    return updated;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
}

export async function depositFunds(db: TxOnly, cmd: MoneyCommand) {
  try {
    const { amount, userId, currency } = moneyCommandSchema.parse(cmd);
    logger.debug('wallet.deposit.start', {
      amount: amount.toString?.() ?? String(amount),
      userId,
      currency,
    });
    ensurePermission('wallet/DEPOSIT');

    const field = fieldFor(currency);
    const wallet = await lockWalletByUserId(db, userId);
    const currentBalance = wallet[field];

    const updated = await db.wallet.update({
      where: { id: wallet.id },
      data: { [field]: currentBalance.plus(amount) },
    });

    logger.info('wallet.deposit.success', {
      userId,
      currency,
      amount: amount.toString?.() ?? String(amount),
      walletId: updated.id,
    });

    return updated;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
}

export const transferOneToOneFunds = async (db: TxOnly, cmd: TransferOneToOneCommand) => {
  try {
    const { amount, fromUserId, toUserId, currency } = transferOneToOneCommandSchema.parse(cmd);
    logger.debug('wallet.transfer.start', {
      amount: amount.toString?.() ?? String(amount),
      fromUserId,
      toUserId,
      currency,
    });
    ensurePermission('wallet/TRANSFER_ONE_TO_ONE');

    // self-transfer: no-op
    if (fromUserId === toUserId) {
      const w = await lockWalletByUserId(db, fromUserId);
      logger.info('wallet.transfer.noop.self', {
        userId: fromUserId,
        currency,
        amount: amount.toString?.() ?? String(amount),
      });
      return { from: w, to: w };
    }

    // 1) önce para çıkışı
    const from = await withDrawFunds(db, { userId: fromUserId, currency, amount });

    // 2) sonra para girişi
    const to = await depositFunds(db, { userId: toUserId, currency, amount });

    logger.info('wallet.transfer.success', {
      currency,
      amount: amount.toString?.() ?? String(amount),
      fromUserId,
      toUserId,
      fromWalletId: from.id,
      toWalletId: to.id,
    });

    return { from, to };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
};

async function lockWalletByUserId(db: TxOnly, userId: string): Promise<Wallet> {
  // Satırı kilitle (yarış koşullarını engelle)
  await db.$queryRawUnsafe(`SELECT 1 FROM "Wallet" WHERE "userId" = $1 FOR UPDATE`, userId);

  const wallet = await db.wallet.findUnique({ where: { userId } });
  if (!wallet) throw new HttpError(404, `Wallet for user: ${userId} is not found`);
  return wallet;
}
