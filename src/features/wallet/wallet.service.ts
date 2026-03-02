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
import { listWithCursorKeyset } from '../../utils/cursor-helper';
import { LeaderboardListView } from '../leaderboard/leaderboard.types';
import {
  WALLET_USD_LEADERBOARD_SORT_CFG,
  WALLET_USD_LEADERBOARD_CURSOR_DEFAULTS,
} from './wallet.config';
import { Decimal } from '@prisma/client/runtime/library';
import { getCurrentPrice } from '../leverage/binance/binance.service';
import {
  MoneyCommand,
  TransferOneToOneCommand,
  FundsReservationCommand,
  PoolTransferCommand,
} from './wallet.types';

const BASE_BALANCE = '3000';

const VUSD_PACK_AMOUNT = new Decimal('10000000');
const VUSD_PACK_PRICE_USD = new Decimal('5.5');
const VUSD_UNIT_PRICE_USD = VUSD_PACK_PRICE_USD.div(VUSD_PACK_AMOUNT);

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
        usdBalance: BASE_BALANCE,
        mode: WalletMode.CROSS,
        distributionType: WalletDistributionType.MANUAL,
      },
    });

    // 4 havuz bakiyesi oluştur (hepsi 0 başlangıç)
    await db.walletPoolBalance.createMany({
      data: ALL_POOLS.map(pool => ({
        walletId: result.id,
        pool,
        usdBalance: 0,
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
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const wallet = await prisma.wallet.findUnique({
      where: { userId },
      include: {
        walletSnapshots: {
          where: { snapshotDate: { gte: todayStart } },
          take: 1,
          orderBy: { snapshotDate: 'asc' },
        },
        poolBalances: true,
        distributions: true,
      },
    });

    if (!wallet) throw new HttpError(404, `Wallet for user: ${userId} is not found`);

    const currentUsd = wallet.usdBalance ?? new Decimal(0);

    let snapshot = wallet.walletSnapshots[0];

    if (!snapshot) {
      snapshot = await prisma.walletSnapshot.create({
        data: {
          walletId: wallet.id,
          usdBalance: currentUsd,
          snapshotDate: todayStart,
        },
      });
      logger.info('wallet.snapshot.lazy_created', { userId, walletId: wallet.id });
    }

    const btcPriceUsdt =
      process.env.NODE_ENV === 'test'
        ? new Decimal(0)
        : await getCurrentPrice('BTCUSDT').catch(() => new Decimal(0));

    const currentTotalUsdValue = currentUsd.mul(VUSD_UNIT_PRICE_USD);

    let btcBalance = '0';
    if (btcPriceUsdt.gt(0)) {
      const btcDecimal = currentTotalUsdValue
        .div(btcPriceUsdt)
        .toDecimalPlaces(8, Decimal.ROUND_DOWN);
      btcBalance = btcDecimal.toFixed(8).replace(/\.?0+$/, '');
      if (btcBalance.endsWith('.')) btcBalance = btcBalance.slice(0, -1);
    }

    const snapTotalUsdValue = snapshot.usdBalance.mul(VUSD_UNIT_PRICE_USD);

    const totalPnL = calculatePnL(currentTotalUsdValue, snapTotalUsdValue);
    const usdPnL = calculatePnL(currentUsd, snapshot.usdBalance);

    const { walletSnapshots, createdAt, updatedAt, ...walletData } = wallet;

    return {
      ...walletData,
      btcBalance,
      pnl: {
        total: totalPnL,
        usd: usdPnL,
      },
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

    if (wallet.mode === WalletMode.ISOLATED) {
      return await withdrawFromPool(db, wallet, pool, source, amount, meta);
    }

    // CROSS mod: mevcut davranış
    const currentBalance = source === 'BALANCE' ? wallet.usdBalance : wallet.usdReserved;
    const field = source === 'BALANCE' ? 'usdBalance' : 'usdReserved';

    const [ok, ruleErr] = await rulesService.runRules<WalletOperationCtx>('wallet.withdraw', {
      currentBalance,
      amount,
    });
    if (!ok) throw ruleErr;

    const newBalance = currentBalance.minus(amount);
    const updated = await db.wallet.update({
      where: { id: wallet.id },
      data: { [field]: newBalance },
    });

    if (meta) {
      await logTransaction(db, wallet.id, amount, currentBalance, newBalance, meta);
    }

    logger.info('wallet.withdraw.success', {
      userId,
      amount: amount.toString(),
      walletId: updated.id,
    });

    return updated;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
}

/** ISOLATED mod: belirli bir havuzdan çekim yapar. */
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
  const currentBalance = pb[field];

  const [ok, ruleErr] = await rulesService.runRules<WalletOperationCtx>('wallet.withdraw', {
    currentBalance,
    amount,
  });
  if (!ok) throw ruleErr;

  const newBalance = currentBalance.minus(amount);
  await db.walletPoolBalance.update({
    where: { walletId_pool: { walletId: wallet.id, pool } },
    data: { [field]: newBalance },
  });

  // Ana Wallet bakiyesini de senkron güncelle
  const updated = await db.wallet.update({
    where: { id: wallet.id },
    data: { [field]: { decrement: amount } },
  });

  if (meta) {
    await logTransaction(db, wallet.id, amount, currentBalance, newBalance, meta, pool);
  }

  // AUTOMATIC dağıtımda çekimden sonra yeniden dağıtım yap
  if (wallet.distributionType === WalletDistributionType.AUTOMATIC) {
    await distributePoolBalances(db, wallet.id);
  }

  logger.info('wallet.withdraw.pool.success', {
    userId: wallet.userId,
    pool,
    amount: amount.toString(),
  });

  return updated;
}

// ────────────────────────────────────────────────────────────────
// Para Yatırma (Deposit)
// ────────────────────────────────────────────────────────────────

/**
 * Para yatırma.
 * CROSS modda: Wallet.usdBalance üzerinden çalışır (pool yok sayılır).
 * ISOLATED modda: Belirtilen pool'a yatırır, AUTOMATIC ise dağıtım yapar.
 */
export async function depositFunds(db: TxOnly, cmd: MoneyCommand, meta?: TransactionMeta) {
  try {
    const { amount, userId, source, pool } = moneyCommandSchema.parse(cmd);
    logger.debug('wallet.deposit.start', {
      amount: amount.toString(),
      userId,
      pool,
    });

    const wallet = await lockWalletByUserId(db, userId);

    if (wallet.mode === WalletMode.ISOLATED) {
      return await depositToPool(db, wallet, pool, source, amount, meta);
    }

    // CROSS mod: mevcut davranış
    const field = source === 'BALANCE' ? 'usdBalance' : 'usdReserved';
    const currentBalance = wallet[field];
    const newBalance = currentBalance.plus(amount);

    const updated = await db.wallet.update({
      where: { id: wallet.id },
      data: { [field]: newBalance },
    });

    if (meta) {
      await logTransaction(db, wallet.id, amount, currentBalance, newBalance, meta);
    }

    logger.info('wallet.deposit.success', {
      userId,
      amount: amount.toString(),
      walletId: updated.id,
    });

    return updated;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
}

/** ISOLATED mod: belirli bir havuza yatırım yapar. */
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

  // Ana Wallet bakiyesini de senkron güncelle
  const updated = await db.wallet.update({
    where: { id: wallet.id },
    data: { [field]: { increment: amount } },
  });

  if (meta) {
    await logTransaction(db, wallet.id, amount, currentBalance, newBalance, meta, pool);
  }

  // AUTOMATIC dağıtımda girdiden sonra yeniden dağıtım yap
  if (wallet.distributionType === WalletDistributionType.AUTOMATIC) {
    await distributePoolBalances(db, wallet.id);
  }

  logger.info('wallet.deposit.pool.success', {
    userId: wallet.userId,
    pool,
    amount: amount.toString(),
  });

  return updated;
}

// ────────────────────────────────────────────────────────────────
// Kullanıcılar Arası Transfer
// ────────────────────────────────────────────────────────────────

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

    if (wallet.mode === WalletMode.ISOLATED) {
      return await reserveFromPool(db, wallet, pool, amount, meta);
    }

    // CROSS mod: mevcut davranış
    const currentBalance = wallet.usdBalance;
    const currentReserved = wallet.usdReserved;
    if (currentBalance.lt(amount)) {
      throw new HttpError(409, 'Insufficient funds', undefined, 'INSUFFICIENT_USD');
    }

    const newBalance = currentBalance.minus(amount);
    const newReserved = currentReserved.plus(amount);

    const updated = await db.wallet.update({
      where: { id: wallet.id },
      data: {
        usdBalance: newBalance,
        usdReserved: newReserved,
      },
    });

    if (meta) {
      await logTransaction(db, wallet.id, amount, currentBalance, newBalance, meta);
    }

    logger.debug('wallet.reserveFunds.success', {
      userId,
      amount: amount.toString(),
      walletId: updated.id,
    });
    return updated;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet.reserveFunds');
  }
};

/** ISOLATED mod: belirli bir havuzdan rezerv yapar. */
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

  // Ana Wallet bakiyesini de senkron güncelle
  const updated = await db.wallet.update({
    where: { id: wallet.id },
    data: {
      usdBalance: { decrement: amount },
      usdReserved: { increment: amount },
    },
  });

  if (meta) {
    await logTransaction(db, wallet.id, amount, currentBalance, newBalance, meta, pool);
  }

  logger.debug('wallet.reserveFunds.pool.success', {
    userId: wallet.userId,
    pool,
    amount: amount.toString(),
  });
  return updated;
}

/**
 * Rezerv edilmiş fonu çözer, aktif bakiyeye geri aktarır.
 * CROSS modda: Wallet alanları üzerinden çalışır.
 * ISOLATED modda: Belirtilen pool'un WalletPoolBalance satırını kullanır.
 */
export const releaseFunds = async (
  db: TxOnly,
  cmd: FundsReservationCommand,
  meta?: TransactionMeta,
) => {
  try {
    const { userId, amount, pool } = fundsReservationCommandSchema.parse(cmd);

    const wallet = await lockWalletByUserId(db, userId);

    if (wallet.mode === WalletMode.ISOLATED) {
      return await releaseToPool(db, wallet, pool, amount, meta);
    }

    // CROSS mod: mevcut davranış
    const currentBalance = wallet.usdBalance;
    const currentReserved = wallet.usdReserved;

    if (currentReserved.lt(amount)) {
      throw new HttpError(400, 'INVALID_RELEASE');
    }

    const newBalance = currentBalance.plus(amount);
    const newReserved = currentReserved.minus(amount);

    const updated = await db.wallet.update({
      where: { id: wallet.id },
      data: {
        usdBalance: newBalance,
        usdReserved: newReserved,
      },
    });

    if (meta) {
      await logTransaction(db, wallet.id, amount, currentBalance, newBalance, meta);
    }

    return updated;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet.releaseFunds');
  }
};

/** ISOLATED mod: belirli bir havuza reserved bakiyeyi geri aktarır. */
async function releaseToPool(
  db: TxOnly,
  wallet: Wallet,
  pool: WalletPool,
  amount: Decimal,
  meta?: TransactionMeta,
) {
  const pb = await lockPoolBalance(db, wallet.id, pool);
  const currentBalance = pb.usdBalance;
  const currentReserved = pb.usdReserved;

  if (currentReserved.lt(amount)) {
    throw new HttpError(400, 'INVALID_RELEASE');
  }

  const newBalance = currentBalance.plus(amount);
  const newReserved = currentReserved.minus(amount);

  await db.walletPoolBalance.update({
    where: { walletId_pool: { walletId: wallet.id, pool } },
    data: {
      usdBalance: newBalance,
      usdReserved: newReserved,
    },
  });

  // Ana Wallet bakiyesini de senkron güncelle
  const updated = await db.wallet.update({
    where: { id: wallet.id },
    data: {
      usdBalance: { increment: amount },
      usdReserved: { decrement: amount },
    },
  });

  if (meta) {
    await logTransaction(db, wallet.id, amount, currentBalance, newBalance, meta, pool);
  }

  return updated;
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

      if (
        wallet.mode === mode &&
        (!distributionType || wallet.distributionType === distributionType)
      ) {
        return wallet; // zaten aynı modda
      }

      if (mode === WalletMode.ISOLATED && wallet.mode === WalletMode.CROSS) {
        // CROSS → ISOLATED: Mevcut bakiyeyi MAIN havuzuna taşı
        await tx.walletPoolBalance.update({
          where: { walletId_pool: { walletId: wallet.id, pool: 'MAIN' } },
          data: {
            usdBalance: wallet.usdBalance,
            usdReserved: wallet.usdReserved,
          },
        });

        // Diğer havuzları sıfırla
        for (const pool of ['ACTIVITY', 'TERMINAL', 'MARKET'] as WalletPool[]) {
          await tx.walletPoolBalance.update({
            where: { walletId_pool: { walletId: wallet.id, pool } },
            data: { usdBalance: 0, usdReserved: 0 },
          });
        }
      }

      if (mode === WalletMode.CROSS && wallet.mode === WalletMode.ISOLATED) {
        // ISOLATED → CROSS: Tüm havuz bakiyelerini konsolide et
        const poolBalances = await tx.walletPoolBalance.findMany({
          where: { walletId: wallet.id },
        });

        let totalUsdBalance = new Decimal(0);
        let totalUsdReserved = new Decimal(0);

        for (const pb of poolBalances) {
          totalUsdBalance = totalUsdBalance.plus(pb.usdBalance);
          totalUsdReserved = totalUsdReserved.plus(pb.usdReserved);
        }

        // Ana Wallet bakiyesini güncelle
        await tx.wallet.update({
          where: { id: wallet.id },
          data: {
            usdBalance: totalUsdBalance,
            usdReserved: totalUsdReserved,
          },
        });

        // Tüm havuzları sıfırla
        for (const pool of ALL_POOLS) {
          await tx.walletPoolBalance.update({
            where: { walletId_pool: { walletId: wallet.id, pool } },
            data: { usdBalance: 0, usdReserved: 0 },
          });
        }
      }

      const updated = await tx.wallet.update({
        where: { id: wallet.id },
        data: {
          mode,
          distributionType: distributionType ?? wallet.distributionType,
        },
      });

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

/**
 * Otomatik dağıtım yüzdelerini ayarlar.
 * Toplam %100 olmalıdır. Yalnızca ISOLATED modda anlamlıdır.
 */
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

      for (const dist of distributions) {
        await tx.walletDistribution.upsert({
          where: { walletId_pool: { walletId: wallet.id, pool: dist.pool } },
          update: { percentage: dist.percentage },
          create: { walletId: wallet.id, pool: dist.pool, percentage: dist.percentage },
        });
      }

      // Eğer ISOLATED + AUTOMATIC ise hemen dağıtım yap
      if (
        wallet.mode === WalletMode.ISOLATED &&
        wallet.distributionType === WalletDistributionType.AUTOMATIC
      ) {
        await distributePoolBalances(tx, wallet.id);
      }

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

    const orderByRaw: Array<{ [key: string]: 'asc' | 'desc' }> = [
      { usdBalance: 'desc' },
      { createdAt: 'desc' },
    ];

    const result = await listWithCursorKeyset<
      Prisma.WalletWhereInput,
      Prisma.WalletGetPayload<{ include: { user: true } }>,
      LeaderboardListView
    >({
      prismaFindMany: args =>
        prisma.wallet.findMany({
          ...(args as Prisma.WalletFindManyArgs),
          include: { user: true },
        }),
      where: {},
      orderByRaw,
      cursor,
      limit: take,
      sortCfg: WALLET_USD_LEADERBOARD_SORT_CFG,
      cursorDefaults: WALLET_USD_LEADERBOARD_CURSOR_DEFAULTS,
      mapRow: row => ({
        id: row.id,
        name: row.user.name ?? null,
        username: row.user.username,
        avatarUrl: row.user.avatarUrl ?? '',
        score: row.usdBalance.toString(),
      }),
    });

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

const calculatePnL = (current: Decimal, initial: Decimal) => {
  const diff = current.minus(initial);
  const percentage = initial.isZero()
    ? new Decimal(0)
    : diff.div(initial).mul(100).toDecimalPlaces(2);

  return {
    amount: diff.toString(),
    percentage: percentage.toNumber(),
  };
};
