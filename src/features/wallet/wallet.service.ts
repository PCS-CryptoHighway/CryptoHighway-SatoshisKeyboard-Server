import logger from '../../core/config/logger';
import {
  moneyCommandSchema,
  transferOneToOneCommandSchema,
  createSolanaChallengeCommandSchema,
  linkSolanaWalletCommandSchema,
  fundsReservationCommandSchema,
} from './wallet.schema';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import {
  Prisma,
  Wallet,
  WalletTransactionType,
  WalletTransactionStatus,
  GameCurrency,
} from '@prisma/client';
import prisma, { Tx, TxOnly } from '../../core/config/db';
import { ensurePermission } from '../../core/services/permission.service';
import { buildChallengeMessage, balanceField, reservedField } from './wallet.utils';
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

const BASE_BALANCE = '3000';

const VUSD_PACK_AMOUNT = new Decimal('10000000');
const VUSD_PACK_PRICE_USD = new Decimal('5.5');
const VUSD_UNIT_PRICE_USD = VUSD_PACK_PRICE_USD.div(VUSD_PACK_AMOUNT);

const GOLD_PACK_AMOUNT = new Decimal('100000');
const GOLD_PACK_PRICE_USD = new Decimal('5');
const GOLD_UNIT_PRICE_USD = GOLD_PACK_PRICE_USD.div(GOLD_PACK_AMOUNT);

export interface TransactionMeta {
  type: WalletTransactionType;
  referenceId?: string;
  referenceType?: string;
  description?: string;
  meta?: any;
}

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
        usdBalance: BASE_BALANCE,
        pcsBalance: 0,
      },
    });
    logger.info('wallet.create.success', { walletId: result.id, userId: result.userId });
    return result;
  } catch (error) {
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
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
};

export const getWalletByUserId = async (userId: string) => {
  // ... existing implementation remains same ...
  try {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const [wallet, goldStats] = await Promise.all([
      prisma.wallet.findUnique({
        where: { userId },
        include: {
          walletSnapshots: {
            where: { snapshotDate: { gte: todayStart } },
            take: 1,
            orderBy: { snapshotDate: 'asc' },
          },
        },
      }),
      calculateUserGoldStats(userId),
    ]);

    if (!wallet) throw new HttpError(404, `Wallet for user: ${userId} is not found`);

    const currentUsd = wallet.usdBalance ?? new Decimal(0);
    const currentGold = goldStats.goldBalance; // Client'ın beklediği net bakiye

    let snapshot = wallet.walletSnapshots[0];

    // Snapshot yoksa, yeni hesaplanan Gold verisiyle oluşturuyoruz
    if (!snapshot) {
      snapshot = await prisma.walletSnapshot.create({
        data: {
          walletId: wallet.id,
          usdBalance: currentUsd,
          goldBalance: currentGold, // Hesaplanan net gold
          pcsBalance: wallet.pcsBalance ?? new Decimal(0),
          snapshotDate: todayStart,
        },
      });
      logger.info('wallet.snapshot.lazy_created', { userId, walletId: wallet.id });
    }

    const btcPriceUsdt = await getCurrentPrice('BTCUSDT').catch(() => new Decimal(0));

    // Toplam USD değeri hesaplama (USD + Gold Değeri)
    const currentTotalUsdValue = currentUsd
      .mul(VUSD_UNIT_PRICE_USD)
      .plus(currentGold.mul(GOLD_UNIT_PRICE_USD));

    let btcBalance = '0';
    if (btcPriceUsdt.gt(0)) {
      const btcDecimal = currentTotalUsdValue
        .div(btcPriceUsdt)
        .toDecimalPlaces(8, Decimal.ROUND_DOWN);
      btcBalance = btcDecimal.toFixed(8).replace(/\.?0+$/, '');
      if (btcBalance.endsWith('.')) btcBalance = btcBalance.slice(0, -1);
    }

    const snapTotalUsdValue = snapshot.usdBalance
      .mul(VUSD_UNIT_PRICE_USD)
      .plus(snapshot.goldBalance.mul(GOLD_UNIT_PRICE_USD));

    // PnL Hesaplamaları
    const totalPnL = calculatePnL(currentTotalUsdValue, snapTotalUsdValue);
    const usdPnL = calculatePnL(currentUsd, snapshot.usdBalance);
    const goldPnL = calculatePnL(currentGold, snapshot.goldBalance);

    // Wallet objesinden eski gold alanlarını (varsa) ve teknik alanları ayıklıyoruz
    const {
      walletSnapshots,
      createdAt,
      updatedAt,
      // @ts-ignore - Schema'dan silindiğinde hata vermemesi için
      goldBalance: _oldBal,
      // @ts-ignore
      goldReserved: _oldRes,
      ...walletData
    } = wallet as any;

    return {
      ...walletData,
      goldBalance: goldStats.goldBalance.toString(),
      goldReserved: goldStats.goldReserved.toString(),
      btcBalance,
      pnl: {
        total: totalPnL,
        usd: usdPnL,
        gold: goldPnL,
      },
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
};

async function logTransaction(
  db: TxOnly,
  walletId: string,
  currency: GameCurrency,
  amount: Decimal | number,
  balanceBefore: Decimal,
  balanceAfter: Decimal,
  meta: TransactionMeta,
) {
  await db.walletTransaction.create({
    data: {
      walletId,
      currency,
      amount: new Decimal(amount),
      balanceBefore,
      balanceAfter,
      type: meta.type,
      referenceId: meta.referenceId,
      referenceType: meta.referenceType,
      description: meta.description,
      meta: meta.meta ?? {},
      status: WalletTransactionStatus.COMPLETED,
    },
  });
}

export async function withDrawFunds(db: TxOnly, cmd: unknown, meta?: TransactionMeta) {
  try {
    const { amount, userId, currency, source = 'BALANCE' } = moneyCommandSchema.parse(cmd);
    logger.debug('wallet.withdraw.start', { amount, userId, currency });
    const field = source === 'BALANCE' ? balanceField(currency) : reservedField(currency);
    const wallet = await lockWalletByUserId(db, userId);
    const currentBalance = wallet[field];
    const [ok, ruleErr] = await rulesService.runRules<WalletOperationCtx>('wallet.withdraw', {
      currency,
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
      await logTransaction(db, wallet.id, currency, amount, currentBalance, newBalance, meta);
    }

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

export async function depositFunds(db: TxOnly, cmd: unknown, meta?: TransactionMeta) {
  try {
    const { amount, userId, currency, source = 'BALANCE' } = moneyCommandSchema.parse(cmd);
    logger.debug('wallet.deposit.start', {
      amount: amount.toString?.() ?? String(amount),
      userId,
      currency,
    });
    const field = source === 'BALANCE' ? balanceField(currency) : reservedField(currency);
    const wallet = await lockWalletByUserId(db, userId);
    const currentBalance = wallet[field];
    const newBalance = currentBalance.plus(amount);

    const updated = await db.wallet.update({
      where: { id: wallet.id },
      data: { [field]: newBalance },
    });

    if (meta) {
      await logTransaction(db, wallet.id, currency, amount, currentBalance, newBalance, meta);
    }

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

export const transferOneToOneFunds = async (
  db: TxOnly,
  cmd: unknown,
  meta?: { from: TransactionMeta; to: TransactionMeta },
) => {
  try {
    const {
      amount,
      fromUserId,
      toUserId,
      currency,
      source = 'BALANCE',
    } = transferOneToOneCommandSchema.parse(cmd);
    logger.debug('wallet.transfer.start', {
      amount: amount.toString?.() ?? String(amount),
      fromUserId,
      toUserId,
      currency,
      source,
    });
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
    const from = await withDrawFunds(
      db,
      { userId: fromUserId, currency, amount, source },
      meta?.from,
    );

    // 2) sonra para girişi
    const to = await depositFunds(db, { userId: toUserId, currency, amount }, meta?.to);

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

/**
 * Aktif bakiyeden rezerv alanına aktarır (örn. teklif, işlem tutarı tutmak için)
 */
export const reserveFunds = async (db: TxOnly, cmd: unknown, meta?: TransactionMeta) => {
  try {
    const { userId, currency, amount } = fundsReservationCommandSchema.parse(cmd);
    logger.debug('wallet.reserveFunds.start', { userId, currency, amount });
    // Wallet'ı kilitle (SELECT ... FOR UPDATE)
    const wallet = await lockWalletByUserId(db, userId);
    const balField = balanceField(currency);
    const resField = reservedField(currency);
    const currentBalance = wallet[balField];
    const currentReserved = wallet[resField];
    if (currentBalance.lt(amount)) {
      const errorCode = currency === 'PCS' ? 'INSUFFICIENT_PCS' : 'INSUFFICIENT_USD';
      throw new HttpError(409, 'Insufficient funds', undefined, errorCode);
    }

    const newBalance = currentBalance.minus(amount);
    const newReserved = currentReserved.plus(amount);

    const updated = await db.wallet.update({
      where: { id: wallet.id },
      data: {
        [balField]: newBalance,
        [resField]: newReserved,
      },
    });

    if (meta) {
      // Reserve logic is usually moving from Balance -> Reserved.
      // We log "RESERVE" transaction.
      // Amount is effectively "Deducted" from Balance for reservation purposes.
      await logTransaction(db, wallet.id, currency, amount, currentBalance, newBalance, meta);
    }

    logger.debug('wallet.reserveFunds.success', {
      userId,
      currency,
      amount: amount.toString?.() ?? String(amount),
      walletId: updated.id,
      wallet: updated,
    });
    return updated;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet.reserveFunds');
  }
};

/**
 * Rezerv edilmiş fonu çözer, aktif bakiyeye geri aktarır
 */
export const releaseFunds = async (db: TxOnly, cmd: unknown, meta?: TransactionMeta) => {
  try {
    const { userId, currency, amount } = fundsReservationCommandSchema.parse(cmd);

    const wallet = await lockWalletByUserId(db, userId);

    const balField = balanceField(currency);
    const resField = reservedField(currency);

    const currentBalance = wallet[balField];
    const currentReserved = wallet[resField];

    if (currentReserved.lt(amount)) {
      throw new HttpError(400, 'INVALID_RELEASE');
    }

    const newBalance = currentBalance.plus(amount);
    const newReserved = currentReserved.minus(amount);

    const updated = await db.wallet.update({
      where: { id: wallet.id },
      data: {
        [balField]: newBalance,
        [resField]: newReserved,
      },
    });

    if (meta) {
      // Release means Reserved -> Balance.
      // Effectively "Adding" back to balance.
      await logTransaction(db, wallet.id, currency, amount, currentBalance, newBalance, meta);
    }

    return updated;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet.releaseFunds');
  }
};

async function lockWalletByUserId(db: TxOnly, userId: string): Promise<Wallet> {
  // Satırı kilitle (yarış koşullarını engelle)
  await db.$queryRawUnsafe(`SELECT 1 FROM "Wallet" WHERE "userId" = $1 FOR UPDATE`, userId);

  const wallet = await db.wallet.findUnique({ where: { userId } });
  if (!wallet) throw new HttpError(404, `Wallet for user: ${userId} is not found`);
  return wallet;
}

const CHALLENGE_TTL_MIN = 5;

export const createSolanaChallenge = async (cmd: unknown) => {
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
          expiresAt: {
            gt: issuedAt,
          },
        },
        data: {
          usedAt: issuedAt,
        },
      });
      return tx.walletLinkChallenge.create({
        data: {
          userId,
          publicKey,
          message,
          nonce,
          expiresAt,
        },
        select: {
          id: true,
          expiresAt: true,
          message: true,
        },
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

export async function linkSolanaWallet(cmd: unknown) {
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
      throw new HttpError(410, 'challenge_expired_or_not_found'); // 410 Gone
    }

    if (challenge.publicKey !== publicKey) {
      throw new HttpError(400, 'public_key_mismatch');
    }

    const msgBytes = new TextEncoder().encode(challenge.message);
    const sigBytes = Buffer.from(signature, 'base64'); // client base64 gönderdi
    const pubBytes = bs58.decode(publicKey);

    const ok = nacl.sign.detached.verify(msgBytes, sigBytes, pubBytes);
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
        solanaLinkStatus: result.solanaLinkStatus as any,
        solanaLinkedAt: result.solanaLinkedAt ? result.solanaLinkedAt.toISOString() : null,
      },
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Wallet');
  }
}

export const getUsdWalletLeaderboard = async (opts: { cursor?: string; limit?: number }) => {
  const { cursor, limit } = opts;
  try {
    logger.debug('wallet.usdLeaderboard.get.start', { cursor, limit });

    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));

    // Sıralama: usdBalance DESC, createdAt DESC (yeni cüzdan önde)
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

const calculateUserGoldStats = async (userId: string) => {
  // Önce GOLD item'ın ID'sini buluyoruz (Ortamlar arası ID farkından etkilenmemek için itemCode kullanıyoruz)
  const goldItem = await prisma.item.findUnique({
    where: { itemCode: 'GOLD' },
    select: { id: true },
  });

  if (!goldItem) {
    return {
      goldBalance: new Decimal(0),
      goldReserved: new Decimal(0),
    };
  }

  const [userItem, reservationAggregate] = await Promise.all([
    prisma.userItem.findUnique({
      where: {
        user_item_unique_user_item: {
          userId,
          itemId: goldItem.id,
          level: 0, // Gold has no level system
        },
      },
      select: { quantity: true },
    }),
    prisma.userItemReservation.aggregate({
      where: {
        userId,
        itemId: goldItem.id,
        status: 'ACTIVE',
      },
      _sum: { quantity: true },
    }),
  ]);

  const goldTotal = new Decimal(userItem?.quantity ?? 0);
  const goldReserved = new Decimal(reservationAggregate._sum.quantity ?? 0);
  const goldBalance = goldTotal.minus(goldReserved);

  return {
    goldBalance,
    goldReserved,
  };
};
