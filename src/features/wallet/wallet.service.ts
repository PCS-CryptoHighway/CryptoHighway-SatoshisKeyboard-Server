import logger from '../../core/config/logger';
import {
  moneyCommandSchema,
  transferOneToOneCommandSchema,
  createSolanaChallengeCommandSchema,
  linkSolanaWalletCommandSchema,
  fundsReservationCommandSchema,
  poolTransferCommandSchema,
} from './wallet.schema';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import {
  Prisma,
  Wallet,
  WalletTransactionType,
  WalletTransactionStatus,
  WalletPool,
  WalletMode,
  WalletDistributionType,
  WalletPoolBalance,
} from '@prisma/client';
import prisma, { Tx, TxOnly } from '../../core/config/db';
import { ensurePermission } from '../../core/services/permission.service';
import { buildChallengeMessage, ALL_POOLS } from './wallet.utils';
import { WalletOperationCtx } from './wallet.rule';
import { rulesService } from '../../core/services/rules.service';
import './wallet.rule';
import crypto from 'crypto';
import { nowPlusMinutes } from '../../utils/time';
import bs58 from 'bs58';
import nacl from 'tweetnacl';
import { LeaderboardListView } from '../leaderboard/leaderboard.types';
import { Decimal } from '@prisma/client/runtime/library';
import {
  MoneyCommand,
  TransferOneToOneCommand,
  FundsReservationCommand,
  PoolTransferCommand,
} from './wallet.types';
import { decodeCursor, encodeCursor } from '../../utils/keyset-helpers';

const BASE_BALANCE = '3000';

export interface TransactionMeta {
  type: WalletTransactionType;
  referenceId?: string;
  referenceType?: string;
  description?: string;
  meta?: any;
}

// ────────────────────────────────────────────────────────────────
// Ortak Yardımcılar
// ────────────────────────────────────────────────────────────────

async function lockWalletByUserId(db: TxOnly, userId: string): Promise<Wallet> {
  await db.$queryRawUnsafe(`SELECT 1 FROM "Wallet" WHERE "userId" = $1 FOR UPDATE`, userId);
  const wallet = await db.wallet.findUnique({ where: { userId } });
  if (!wallet) throw new HttpError(404, `Wallet for user: ${userId} is not found`);
  return wallet;
}

async function lockPoolBalance(
  db: TxOnly,
  walletId: string,
  pool: WalletPool,
): Promise<WalletPoolBalance> {
  await db.$queryRawUnsafe(
    `SELECT 1 FROM "WalletPoolBalance" WHERE "walletId" = $1 AND "pool" = $2::"WalletPool" FOR UPDATE`,
    walletId,
    pool,
  );
  const pb = await db.walletPoolBalance.findUnique({
    where: { walletId_pool: { walletId, pool } },
  });
  if (!pb) throw new HttpError(404, `Pool balance not found: ${pool}`);
  return pb;
}

function getOperationalPool(wallet: Wallet, pool: WalletPool): WalletPool {
  return wallet.mode === WalletMode.CROSS ? 'MAIN' : pool;
}

async function sumWalletPools(db: TxOnly | Tx, walletId: string) {
  const poolBalances = await db.walletPoolBalance.findMany({ where: { walletId } });
  const usdBalance = poolBalances.reduce((sum, pb) => sum.plus(pb.usdBalance), new Decimal(0));
  const usdReserved = poolBalances.reduce((sum, pb) => sum.plus(pb.usdReserved), new Decimal(0));
  return { usdBalance, usdReserved };
}

async function logTransaction(
  db: TxOnly,
  walletId: string,
  amount: Decimal | number,
  balanceBefore: Decimal,
  balanceAfter: Decimal,
  meta: TransactionMeta,
  pool?: WalletPool,
) {
  await db.walletTransaction.create({
    data: {
      walletId,
      currency: 'USD',
      amount: new Decimal(amount),
      balanceBefore,
      balanceAfter,
      type: meta.type,
      referenceId: meta.referenceId,
      referenceType: meta.referenceType,
      description: meta.description,
      meta: meta.meta ?? {},
      status: WalletTransactionStatus.COMPLETED,
      pool: pool ?? null,
    },
  });
}

// ────────────────────────────────────────────────────────────────
// Cüzdan Oluşturma & Silme
// ────────────────────────────────────────────────────────────────

/** Cüzdan oluşturma. 4 adet WalletPoolBalance satırı ve varsayılan dağıtımlar oluşturur. */
export const createWallet = async (userId: string, db: Tx = prisma) => {
  try {
    logger.debug('wallet.create.start', { userId });
    const existingWallet = await db.wallet.findUnique({ where: { userId } });
    if (existingWallet) {
      logger.info('wallet.create.exists', { userId });
      return existingWallet;
    }

    const result = await db.wallet.create({
      data: {
        userId,
        mode: WalletMode.CROSS,
        distributionType: WalletDistributionType.MANUAL,
      },
    });

    // 4 havuz bakiyesi oluştur (hepsi 0 başlangıç)
    await db.walletPoolBalance.createMany({
      data: ALL_POOLS.map(pool => ({
        walletId: result.id,
        pool,
        usdBalance: pool === 'MAIN' ? BASE_BALANCE : 0,
        usdReserved: 0,
      })),
    });

    // Varsayılan dağıtım: MAIN %100, diğerleri %0
    await db.walletDistribution.createMany({
      data: ALL_POOLS.map(pool => ({
        walletId: result.id,
        pool,
        percentage: pool === 'MAIN' ? 100 : 0,
      })),
    });

    logger.info('wallet.create.success', { walletId: result.id, userId: result.userId });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
};

/** Cüzdan silme. */
export const deleteWallet = async (id: string) => {
  try {
    logger.debug('wallet.delete.start', { id });
    const result = await prisma.wallet.delete({ where: { id } });
    logger.info('wallet.delete.success', { walletId: result.id });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
};

// ────────────────────────────────────────────────────────────────
// Cüzdan Sorgulama
// ────────────────────────────────────────────────────────────────

/** Tekil cüzdan sorgusu (id ile). */
export const getWallet = async (id: string) => {
  try {
    logger.debug('wallet.get.start', { id });
    const result = await prisma.wallet.findUnique({ where: { id } });
    if (!result) throw new HttpError(404, `Wallet with id: ${id} is not found`);
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
};

/** Kullanıcı ID'si ile cüzdan sorgusu (havuz bakiyeleri + dağıtımlar dahil). */
export const getWalletByUserId = async (userId: string) => {
  try {
    const wallet = await prisma.wallet.findUnique({
      where: { userId },
      include: {
        poolBalances: true,
        distributions: true,
      },
    });

    if (!wallet) throw new HttpError(404, `Wallet for user: ${userId} is not found`);
    const usdBalance = wallet.poolBalances.reduce((sum, pb) => sum.plus(pb.usdBalance), new Decimal(0));
    const usdReserved = wallet.poolBalances.reduce((sum, pb) => sum.plus(pb.usdReserved), new Decimal(0));

    return {
      ...wallet,
      usdBalance,
      usdReserved,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
};

// ────────────────────────────────────────────────────────────────
// Para Çekme (Withdraw)
// ────────────────────────────────────────────────────────────────

/**
 * Para çekme.
 * CROSS modda: Wallet.usdBalance üzerinden çalışır (pool yok sayılır).
 * ISOLATED modda: Belirtilen pool'un WalletPoolBalance satırından çeker.
 */
export async function withDrawFunds(db: TxOnly, cmd: MoneyCommand, meta?: TransactionMeta) {
  try {
    const { amount, userId, source, pool } = moneyCommandSchema.parse(cmd);
    logger.debug('wallet.withdraw.start', { amount, userId, pool });
    const wallet = await lockWalletByUserId(db, userId);
    const operationalPool = getOperationalPool(wallet, pool);
    return await withdrawFromPool(db, wallet, operationalPool, source, amount, meta);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
}

async function withdrawFromPool(
  db: TxOnly,
  wallet: Wallet,
  pool: WalletPool,
  source: 'BALANCE' | 'RESERVED',
  amount: Decimal,
  meta?: TransactionMeta,
) {
  const pb = await lockPoolBalance(db, wallet.id, pool);
  const field = source === 'BALANCE' ? 'usdBalance' : 'usdReserved';
  let actualPool = pool;
  let currentBalance = pb[field];

  if (source === 'RESERVED' && currentBalance.lt(amount) && pool !== 'MAIN') {
    logger.warn('wallet.withdraw.reserved_fallback', {
      userId: wallet.userId,
      requestedPool: pool,
      amount: amount.toString(),
      poolReserved: currentBalance.toString(),
    });
    const mainPb = await lockPoolBalance(db, wallet.id, 'MAIN');
    if (mainPb.usdReserved.gte(amount)) {
      actualPool = 'MAIN';
      currentBalance = mainPb.usdReserved;
    }
  }

  const [ok, ruleErr] = await rulesService.runRules<WalletOperationCtx>('wallet.withdraw', {
    currentBalance,
    amount,
  });
  if (!ok) throw ruleErr;
  const newBalance = currentBalance.minus(amount);
  await db.walletPoolBalance.update({
    where: { walletId_pool: { walletId: wallet.id, pool: actualPool } },
    data: { [field]: newBalance },
  });
  // Dual-write: keep Wallet.usdBalance/usdReserved in sync
  await db.wallet.update({
    where: { id: wallet.id },
    data: { [field]: { decrement: amount } },
  });
  if (meta) {
    await logTransaction(db, wallet.id, amount, currentBalance, newBalance, meta, actualPool);
  }
  if (wallet.mode === WalletMode.ISOLATED && wallet.distributionType === WalletDistributionType.AUTOMATIC) {
    await distributePoolBalances(db, wallet.id);
  }
  logger.info('wallet.withdraw.pool.success', {
    userId: wallet.userId,
    pool: actualPool,
    amount: amount.toString(),
  });
  return wallet;
}

export async function depositFunds(db: TxOnly, cmd: MoneyCommand, meta?: TransactionMeta) {
  try {
    const { amount, userId, source, pool } = moneyCommandSchema.parse(cmd);
    logger.debug('wallet.deposit.start', {
      amount: amount.toString(),
      userId,
      pool,
    });
    const wallet = await lockWalletByUserId(db, userId);
    const operationalPool = getOperationalPool(wallet, pool);
    return await depositToPool(db, wallet, operationalPool, source, amount, meta);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
}

async function depositToPool(
  db: TxOnly,
  wallet: Wallet,
  pool: WalletPool,
  source: 'BALANCE' | 'RESERVED',
  amount: Decimal,
  meta?: TransactionMeta,
) {
  const pb = await lockPoolBalance(db, wallet.id, pool);
  const field = source === 'BALANCE' ? 'usdBalance' : 'usdReserved';
  const currentBalance = pb[field];
  const newBalance = currentBalance.plus(amount);
  await db.walletPoolBalance.update({
    where: { walletId_pool: { walletId: wallet.id, pool } },
    data: { [field]: newBalance },
  });
  // Dual-write: keep Wallet.usdBalance/usdReserved in sync
  await db.wallet.update({
    where: { id: wallet.id },
    data: { [field]: { increment: amount } },
  });
  if (meta) {
    await logTransaction(db, wallet.id, amount, currentBalance, newBalance, meta, pool);
  }
  if (wallet.mode === WalletMode.ISOLATED && wallet.distributionType === WalletDistributionType.AUTOMATIC) {
    await distributePoolBalances(db, wallet.id);
  }
  logger.info('wallet.deposit.pool.success', {
    userId: wallet.userId,
    pool,
    amount: amount.toString(),
  });
  return wallet;
}

export const transferOneToOneFunds = async (
  db: TxOnly,
  cmd: TransferOneToOneCommand,
  meta?: { from: TransactionMeta; to: TransactionMeta },
) => {
  try {
    const { amount, fromUserId, toUserId, source } = transferOneToOneCommandSchema.parse(cmd);
    logger.debug('wallet.transfer.start', {
      amount: amount.toString(),
      fromUserId,
      toUserId,
      source,
    });
    if (fromUserId === toUserId) {
      const w = await lockWalletByUserId(db, fromUserId);
      logger.info('wallet.transfer.noop.self', {
        userId: fromUserId,
        amount: amount.toString(),
      });
      return { from: w, to: w };
    }

    const from = await withDrawFunds(db, { userId: fromUserId, amount, source }, meta?.from);
    const to = await depositFunds(db, { userId: toUserId, amount }, meta?.to);

    logger.info('wallet.transfer.success', {
      amount: amount.toString(),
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

// ────────────────────────────────────────────────────────────────
// Fon Rezervasyon & Serbest Bırakma
// ────────────────────────────────────────────────────────────────

/**
 * Aktif bakiyeden rezerv alanına aktarır.
 * CROSS modda: Wallet alanları üzerinden çalışır.
 * ISOLATED modda: Belirtilen pool'un WalletPoolBalance satırını kullanır.
 */
export const reserveFunds = async (
  db: TxOnly,
  cmd: FundsReservationCommand,
  meta?: TransactionMeta,
) => {
  try {
    const { userId, amount, pool } = fundsReservationCommandSchema.parse(cmd);
    logger.debug('wallet.reserveFunds.start', { userId, amount, pool });
    const wallet = await lockWalletByUserId(db, userId);
    const operationalPool = getOperationalPool(wallet, pool);
    return await reserveFromPool(db, wallet, operationalPool, amount, meta);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet.reserveFunds');
  }
};

async function reserveFromPool(
  db: TxOnly,
  wallet: Wallet,
  pool: WalletPool,
  amount: Decimal,
  meta?: TransactionMeta,
) {
  const pb = await lockPoolBalance(db, wallet.id, pool);
  const currentBalance = pb.usdBalance;
  const currentReserved = pb.usdReserved;
  if (currentBalance.lt(amount)) {
    throw new HttpError(409, 'Insufficient funds', undefined, 'INSUFFICIENT_USD');
  }
  const newBalance = currentBalance.minus(amount);
  const newReserved = currentReserved.plus(amount);
  await db.walletPoolBalance.update({
    where: { walletId_pool: { walletId: wallet.id, pool } },
    data: {
      usdBalance: newBalance,
      usdReserved: newReserved,
    },
  });
  if (meta) {
    await logTransaction(db, wallet.id, amount, currentBalance, newBalance, meta, pool);
  }

  if (wallet.mode === WalletMode.ISOLATED && wallet.distributionType === WalletDistributionType.AUTOMATIC) {
    await distributePoolBalances(db, wallet.id);
  }
  logger.debug('wallet.reserveFunds.pool.success', {
    userId: wallet.userId,
    pool,
    amount: amount.toString(),
  });
  return wallet;
}

export const releaseFunds = async (
  db: TxOnly,
  cmd: FundsReservationCommand,
  meta?: TransactionMeta,
) => {
  try {
    const { userId, amount, pool } = fundsReservationCommandSchema.parse(cmd);
    const wallet = await lockWalletByUserId(db, userId);
    const operationalPool = getOperationalPool(wallet, pool);
    return await releaseToPool(db, wallet, operationalPool, amount, meta);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet.releaseFunds');
  }
};

async function releaseToPool(
  db: TxOnly,
  wallet: Wallet,
  pool: WalletPool,
  amount: Decimal,
  meta?: TransactionMeta,
) {
  const pb = await lockPoolBalance(db, wallet.id, pool);

  if (pb.usdReserved.lt(amount) && pool !== 'MAIN') {
    logger.warn('wallet.release.pool_fallback', {
      userId: wallet.userId,
      requestedPool: pool,
      amount: amount.toString(),
      poolReserved: pb.usdReserved.toString(),
    });
    const mainPb = await lockPoolBalance(db, wallet.id, 'MAIN');
    if (mainPb.usdReserved.gte(amount)) {
      const newBalance = mainPb.usdBalance.plus(amount);
      const newReserved = mainPb.usdReserved.minus(amount);
      await db.walletPoolBalance.update({
        where: { walletId_pool: { walletId: wallet.id, pool: 'MAIN' } },
        data: { usdBalance: newBalance, usdReserved: newReserved },
      });
      if (meta) {
        await logTransaction(db, wallet.id, amount, mainPb.usdBalance, newBalance, meta, 'MAIN');
      }
      if (wallet.mode === WalletMode.ISOLATED && wallet.distributionType === WalletDistributionType.AUTOMATIC) {
        await distributePoolBalances(db, wallet.id);
      }
      return wallet;
    }
    throw new HttpError(400, 'INVALID_RELEASE');
  }

  if (pb.usdReserved.lt(amount)) {
    throw new HttpError(400, 'INVALID_RELEASE');
  }

  const newBalance = pb.usdBalance.plus(amount);
  const newReserved = pb.usdReserved.minus(amount);

  await db.walletPoolBalance.update({
    where: { walletId_pool: { walletId: wallet.id, pool } },
    data: {
      usdBalance: newBalance,
      usdReserved: newReserved,
    },
  });

  if (meta) {
    await logTransaction(db, wallet.id, amount, pb.usdBalance, newBalance, meta, pool);
  }

  if (wallet.mode === WalletMode.ISOLATED && wallet.distributionType === WalletDistributionType.AUTOMATIC) {
    await distributePoolBalances(db, wallet.id);
  }

  return wallet;
}

/**
 * Sistem operasyonları için kural kontrolü yapmadan zorla bakiye düşer.
 * Negatif bakiyeye izin verir (ör: refund chargeback).
 */
export async function forceWithDrawFunds(
  db: TxOnly,
  cmd: {
    userId: string;
    amount: Decimal | number | string;
    source?: 'BALANCE' | 'RESERVED';
    pool?: WalletPool;
  },
  meta?: TransactionMeta,
) {
  const amount = new Decimal(cmd.amount);
  if (amount.lte(0)) {
    throw new HttpError(400, 'Amount must be greater than 0');
  }

  const source = cmd.source ?? 'BALANCE';
  const pool = cmd.pool ?? 'MAIN';
  const wallet = await lockWalletByUserId(db, cmd.userId);
  const operationalPool = getOperationalPool(wallet, pool);
  const pb = await lockPoolBalance(db, wallet.id, operationalPool);
  const field = source === 'BALANCE' ? 'usdBalance' : 'usdReserved';
  const currentBalance = pb[field];
  const newBalance = currentBalance.minus(amount);

  await db.walletPoolBalance.update({
    where: { walletId_pool: { walletId: wallet.id, pool: operationalPool } },
    data: { [field]: newBalance },
  });

  if (meta) {
    await logTransaction(db, wallet.id, amount, currentBalance, newBalance, meta, operationalPool);
  }

  logger.info('wallet.forceWithdraw.pool.success', {
    userId: wallet.userId,
    pool: operationalPool,
    source,
    amount: amount.toString(),
    previous: currentBalance.toString(),
    next: newBalance.toString(),
  });

  return wallet;
}
// ────────────────────────────────────────────────────────────────
// Havuzlar Arası Transfer (Sadece ISOLATED mod)
// ────────────────────────────────────────────────────────────────

/**
 * Havuzlar arası fon transferi (ISOLATED + MANUAL modda kullanılır).
 * fromPool'dan toPool'a belirtilen miktarı aktarır.
 */
export const transferBetweenPools = async (db: TxOnly, cmd: PoolTransferCommand) => {
  try {
    const { userId, amount, fromPool, toPool } = poolTransferCommandSchema.parse(cmd);
    logger.debug('wallet.poolTransfer.start', { userId, amount, fromPool, toPool });

    if (fromPool === toPool) {
      throw new HttpError(400, 'Cannot transfer to the same pool', undefined, 'SAME_POOL');
    }

    const wallet = await lockWalletByUserId(db, userId);

    if (wallet.mode !== WalletMode.ISOLATED) {
      throw new HttpError(
        400,
        'Pool transfer only available in ISOLATED mode',
        undefined,
        'NOT_ISOLATED',
      );
    }

    if (wallet.distributionType === WalletDistributionType.AUTOMATIC) {
      throw new HttpError(
        400,
        'Pool transfer is not allowed in AUTOMATIC distribution mode',
        undefined,
        'AUTO_MODE_POOL_TRANSFER_FORBIDDEN',
      );
    }

    // Kaynak havuzdan çek
    const sourcePb = await lockPoolBalance(db, wallet.id, fromPool);
    const sourceBalance = sourcePb.usdBalance;

    if (sourceBalance.lt(amount)) {
      throw new HttpError(409, 'Insufficient pool balance', undefined, 'INSUFFICIENT_USD');
    }

    await db.walletPoolBalance.update({
      where: { walletId_pool: { walletId: wallet.id, pool: fromPool } },
      data: { usdBalance: sourceBalance.minus(amount) },
    });

    // Hedef havuza ekle
    const targetPb = await lockPoolBalance(db, wallet.id, toPool);
    const targetBalance = targetPb.usdBalance;

    await db.walletPoolBalance.update({
      where: { walletId_pool: { walletId: wallet.id, pool: toPool } },
      data: { usdBalance: targetBalance.plus(amount) },
    });

    // Transaction log
    await logTransaction(
      db,
      wallet.id,
      amount,
      sourceBalance,
      sourceBalance.minus(amount),
      {
        type: WalletTransactionType.POOL_TRANSFER,
        description: `Pool transfer: ${fromPool} → ${toPool}`,
        meta: { fromPool, toPool },
      },
      fromPool,
    );

    logger.info('wallet.poolTransfer.success', {
      userId,
      amount: amount.toString(),
      fromPool,
      toPool,
    });

    return { fromPool, toPool, amount: amount.toString() };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet.poolTransfer');
  }
};

// ────────────────────────────────────────────────────────────────
// Otomatik Dağıtım Motoru
// ────────────────────────────────────────────────────────────────

/**
 * Tüm havuzların toplam serbest USD bakiyesini yüzdelere göre yeniden dağıtır.
 * Sadece ISOLATED + AUTOMATIC modda anlamlıdır.
 * Reserved bakiyelere dokunmaz, sadece usdBalance'ları yeniden bölüştürür.
 */
export async function distributePoolBalances(db: TxOnly, walletId: string) {
  const distributions = await db.walletDistribution.findMany({
    where: { walletId },
  });
  if (!distributions.length) return;

  const poolBalances = await db.walletPoolBalance.findMany({
    where: { walletId },
  });

  // Toplam serbest bakiyeyi hesapla (tüm havuzların usdBalance toplamı)
  const totalFreeBalance = poolBalances.reduce(
    (sum, pb) => sum.plus(pb.usdBalance),
    new Decimal(0),
  );

  // Her havuza hedef bakiyeyi hesapla
  for (const dist of distributions) {
    const targetBalance = totalFreeBalance.mul(dist.percentage).div(100).floor();
    await db.walletPoolBalance.update({
      where: { walletId_pool: { walletId, pool: dist.pool } },
      data: { usdBalance: targetBalance },
    });
  }

  logger.debug('wallet.distribute.success', {
    walletId,
    totalFreeBalance: totalFreeBalance.toString(),
  });
}

// ────────────────────────────────────────────────────────────────
// Cüzdan Modu & Dağıtım Ayarları
// ────────────────────────────────────────────────────────────────

/**
 * Cüzdan modunu değiştirir (CROSS ↔ ISOLATED).
 * ISOLATED'dan CROSS'a geçişte: tüm havuz bakiyeleri konsolide edilir.
 * CROSS'tan ISOLATED'a geçişte: mevcut bakiye MAIN havuzuna taşınır.
 */
export const setWalletMode = async (
  userId: string,
  mode: WalletMode,
  distributionType?: WalletDistributionType,
) => {
  try {
    logger.debug('wallet.setMode.start', { userId, mode, distributionType });

    return await prisma.$transaction(async tx => {
      const wallet = await lockWalletByUserId(tx, userId);

      const nextDistributionType =
        mode === WalletMode.CROSS
          ? WalletDistributionType.MANUAL
          : (distributionType ?? wallet.distributionType);

      if (wallet.mode === mode && wallet.distributionType === nextDistributionType) {
        return wallet;
      }

      const totals = await sumWalletPools(tx, wallet.id);

      if (wallet.mode === WalletMode.CROSS && mode === WalletMode.ISOLATED && totals.usdReserved.gt(0)) {
        logger.warn('wallet.setMode.active_reserves', {
          userId,
          totalReserved: totals.usdReserved.toString(),
        });
      }

      await tx.walletPoolBalance.update({
        where: { walletId_pool: { walletId: wallet.id, pool: 'MAIN' } },
        data: {
          usdBalance: totals.usdBalance,
          usdReserved: totals.usdReserved,
        },
      });

      for (const pool of ['ACTIVITY', 'TERMINAL', 'MARKET'] as WalletPool[]) {
        await tx.walletPoolBalance.update({
          where: { walletId_pool: { walletId: wallet.id, pool } },
          data: { usdBalance: 0, usdReserved: 0 },
        });
      }

      const updated = await tx.wallet.update({
        where: { id: wallet.id },
        data: {
          mode,
          distributionType: nextDistributionType,
        },
      });

      if (mode === WalletMode.ISOLATED && nextDistributionType === WalletDistributionType.AUTOMATIC) {
        await distributePoolBalances(tx, wallet.id);
      }

      logger.info('wallet.setMode.success', {
        userId,
        mode,
        distributionType: updated.distributionType,
      });

      return updated;
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet.setMode');
  }
};

export const setDistribution = async (
  userId: string,
  distributions: Array<{ pool: WalletPool; percentage: number }>,
) => {
  try {
    logger.debug('wallet.setDistribution.start', { userId, distributions });

    const total = distributions.reduce((sum, d) => sum + d.percentage, 0);
    if (total !== 100) {
      throw new HttpError(400, 'Distribution percentages must sum to 100');
    }

    return await prisma.$transaction(async tx => {
      const wallet = await lockWalletByUserId(tx, userId);
      if (wallet.mode !== WalletMode.ISOLATED) {
        throw new HttpError(400, 'Distribution is only available in ISOLATED mode');
      }

      for (const dist of distributions) {
        await tx.walletDistribution.upsert({
          where: { walletId_pool: { walletId: wallet.id, pool: dist.pool } },
          update: { percentage: dist.percentage },
          create: { walletId: wallet.id, pool: dist.pool, percentage: dist.percentage },
        });
      }

      // Save distribution aksiyonunda, ISOLATED modda seçilen dağılımı hemen uygula.
      // AUTOMATIC modda bu davranış zaten süreklidir; MANUAL modda ise tek-seferlik uygulama sağlar.
      await distributePoolBalances(tx, wallet.id);

      logger.info('wallet.setDistribution.success', { userId });

      return { distributions };
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet.setDistribution');
  }
};

// ────────────────────────────────────────────────────────────────
// Solana Wallet Linking
// ────────────────────────────────────────────────────────────────

const CHALLENGE_TTL_MIN = 5;

export const createSolanaChallenge = async (cmd: { userId: string; publicKey: string }) => {
  try {
    const { userId, publicKey } = createSolanaChallengeCommandSchema.parse(cmd);
    ensurePermission('wallet/OWN_CREATE_SOLANA_CHALLENGE', {
      ownerId: userId,
      allowRoles: ['USER'],
    });
    const appName = 'CryptoHighway';
    const issuedAt = new Date();
    const expiresAt = nowPlusMinutes(CHALLENGE_TTL_MIN);
    const nonce = crypto.randomBytes(12).toString('hex');
    const message = buildChallengeMessage({
      appName,
      userId,
      publicKey,
      nonce,
      issuedAt,
      expiresAt,
    });
    const created = await prisma.$transaction(async tx => {
      await tx.walletLinkChallenge.updateMany({
        where: {
          userId,
          publicKey,
          usedAt: null,
          expiresAt: { gt: issuedAt },
        },
        data: { usedAt: issuedAt },
      });
      return tx.walletLinkChallenge.create({
        data: { userId, publicKey, message, nonce, expiresAt },
        select: { id: true, expiresAt: true, message: true },
      });
    });

    return {
      challengeId: created.id,
      expiresAt: created.expiresAt.toISOString(),
      message: created.message,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
};

export async function linkSolanaWallet(cmd: {
  userId: string;
  challengeId: string;
  publicKey: string;
  signature: string;
  provider?: string;
}) {
  try {
    const { userId, challengeId, publicKey, signature, provider } =
      linkSolanaWalletCommandSchema.parse(cmd);
    ensurePermission('wallet/OWN_LINK_SOLANA_WALLET', { ownerId: userId, allowRoles: ['USER'] });
    const challenge = await prisma.walletLinkChallenge.findFirst({
      where: {
        id: challengeId,
        userId,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: {
        id: true,
        userId: true,
        publicKey: true,
        message: true,
        expiresAt: true,
      },
    });

    if (!challenge) {
      throw new HttpError(410, 'challenge_expired_or_not_found');
    }

    if (challenge.publicKey !== publicKey) {
      throw new HttpError(400, 'public_key_mismatch');
    }

    const msgBytes = new TextEncoder().encode(challenge.message);
    let ok = false;

    try {
      const sigBytes = Buffer.from(signature, 'base64');
      const pubBytes = bs58.decode(publicKey);
      ok = nacl.sign.detached.verify(msgBytes, sigBytes, pubBytes);
    } catch {
      ok = false;
    }

    if (!ok) {
      throw new HttpError(400, 'invalid_signature');
    }

    const now = new Date();
    const result = await prisma.$transaction(async tx => {
      const wallet = await tx.wallet.update({
        where: { userId },
        data: {
          solanaPublicKey: publicKey,
          solanaProvider: provider ?? undefined,
          solanaLinkStatus: 'VERIFIED',
          solanaLinkedAt: now,
        },
        select: {
          solanaPublicKey: true,
          solanaProvider: true,
          solanaLinkStatus: true,
          solanaLinkedAt: true,
        },
      });

      await tx.walletLinkChallenge.update({
        where: { id: challenge.id },
        data: { usedAt: now, wallet: { connect: { userId } } },
      });

      return wallet;
    });

    return {
      linked: true,
      wallet: {
        solanaPublicKey: result.solanaPublicKey!,
        solanaProvider: result.solanaProvider ?? null,
        solanaLinkStatus: result.solanaLinkStatus,
        solanaLinkedAt: result.solanaLinkedAt ? result.solanaLinkedAt.toISOString() : null,
      },
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
}

// ────────────────────────────────────────────────────────────────
// Leaderboard
// ────────────────────────────────────────────────────────────────

export const getUsdWalletLeaderboard = async (opts: { cursor?: string; limit?: number }) => {
  const { cursor, limit } = opts;
  try {
    logger.debug('wallet.usdLeaderboard.get.start', { cursor, limit });

    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));

    const decoded = decodeCursor<{ score: string; createdAt: string; id: string }>(cursor);
    let cursorWhere = Prisma.empty;

    if (decoded?.score && decoded?.createdAt && decoded?.id) {
      const score = new Decimal(decoded.score);
      const createdAt = new Date(decoded.createdAt);
      if (!Number.isNaN(createdAt.getTime())) {
        cursorWhere = Prisma.sql`
          AND (
            pb.total_usd_balance < ${score}
            OR (
              pb.total_usd_balance = ${score}
              AND (
                w."createdAt" < ${createdAt}
                OR (w."createdAt" = ${createdAt} AND w.id < ${decoded.id})
              )
            )
          )
        `;
      }
    }

    const rows = await prisma.$queryRaw<
      Array<{
        id: string;
        createdAt: Date;
        username: string;
        name: string | null;
        avatarUrl: string | null;
        score: Decimal;
      }>
    >(Prisma.sql`
      WITH pb AS (
        SELECT
          "walletId",
          COALESCE(SUM("usdBalance"), 0)::numeric AS total_usd_balance
        FROM "WalletPoolBalance"
        GROUP BY "walletId"
      )
      SELECT
        w.id,
        w."createdAt",
        u.username,
        u.name,
        u."avatarUrl" AS "avatarUrl",
        COALESCE(pb.total_usd_balance, 0)::numeric AS score
      FROM "Wallet" w
      JOIN "User" u ON u.id = w."userId"
      LEFT JOIN pb ON pb."walletId" = w.id
      WHERE 1 = 1
      ${cursorWhere}
      ORDER BY score DESC, w."createdAt" DESC, w.id DESC
      LIMIT ${take}
    `);

    const data: LeaderboardListView[] = rows.map(row => ({
      id: row.id,
      name: row.name ?? null,
      username: row.username,
      avatarUrl: row.avatarUrl ?? '',
      score: row.score.toString(),
    }));

    const last = rows[rows.length - 1];
    const nextCursor = last
      ? encodeCursor({
          score: last.score.toString(),
          createdAt: last.createdAt.toISOString(),
          id: last.id,
        })
      : undefined;

    const result = { data, cursor: nextCursor, limit: take };

    logger.info('wallet.usdLeaderboard.get.success', { count: result.data.length });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet.usdLeaderboard');
  }
};

// ────────────────────────────────────────────────────────────────
// PnL Hesaplamaları
// ────────────────────────────────────────────────────────────────

// ────────────────────────────────────────────────────────────────
// Strategy Mode (Barbell Toggle)
// ────────────────────────────────────────────────────────────────

/**
 * Sets the wallet strategy mode (BARBELL or SIGNAL_FOLLOW).
 *
 * BARBELL (toggle ON): Manual market trading allowed within 10% risk cap.
 * SIGNAL_FOLLOW (toggle OFF): Manual trading blocked — all non-signal positions auto-closed.
 *
 * @param userId - User ID
 * @param mode - Target strategy mode
 */
export const setStrategyMode = async (
  userId: string,
  mode: 'BARBELL' | 'SIGNAL_FOLLOW',
) => {
  try {
    logger.info('wallet.setStrategyMode.start', { userId, mode });

    const wallet = await prisma.wallet.findUnique({ where: { userId } });
    if (!wallet) throw new HttpError(404, `Wallet for user: ${userId} is not found`);

    if (wallet.strategyMode === mode) {
      logger.info('wallet.setStrategyMode.noop', { userId, mode });
      return wallet;
    }

    // When switching to SIGNAL_FOLLOW, close all non-signal open positions
    if (mode === 'SIGNAL_FOLLOW') {
      const { closeAllPositions } = await import('../leverage/position/position.service');
      // Close positions that are NOT from signal (e.g., MARKETPLACE source)
      const openNonSignalPositions = await prisma.position.findMany({
        where: {
          userId,
          status: 'OPEN',
          source: { not: 'SIGNAL' },
        },
      });

      if (openNonSignalPositions.length > 0) {
        await closeAllPositions(userId);
        logger.info('wallet.setStrategyMode.closedMarketPositions', {
          userId,
          closed: openNonSignalPositions.length,
        });
      }
    }

    const updated = await prisma.wallet.update({
      where: { userId },
      data: { strategyMode: mode },
    });

    logger.info('wallet.setStrategyMode.success', { userId, mode });
    return updated;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet.setStrategyMode');
  }
};


