"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUsdWalletLeaderboard = exports.createSolanaChallenge = exports.releaseFunds = exports.reserveFunds = exports.transferOneToOneFunds = exports.getWalletByUserId = exports.getWallet = exports.deleteWallet = exports.createWallet = void 0;
exports.withDrawFunds = withDrawFunds;
exports.depositFunds = depositFunds;
exports.linkSolanaWallet = linkSolanaWallet;
const logger_1 = __importDefault(require("../../core/config/logger"));
const wallet_schema_1 = require("./wallet.schema");
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const client_1 = require("@prisma/client");
const db_1 = __importDefault(require("../../core/config/db"));
const permission_service_1 = require("../../core/services/permission.service");
const wallet_utils_1 = require("./wallet.utils");
const rules_service_1 = require("../../core/services/rules.service");
require("./wallet.rule");
const crypto_1 = __importDefault(require("crypto"));
const time_1 = require("../../utils/time");
const bs58_1 = __importDefault(require("bs58"));
const tweetnacl_1 = __importDefault(require("tweetnacl"));
const cursor_helper_1 = require("../../utils/cursor-helper");
const wallet_config_1 = require("./wallet.config");
const library_1 = require("@prisma/client/runtime/library");
const binance_service_1 = require("../leverage/binance/binance.service");
const BASE_BALANCE = '3000';
const VUSD_PACK_AMOUNT = new library_1.Decimal('10000000');
const VUSD_PACK_PRICE_USD = new library_1.Decimal('5.5');
const VUSD_UNIT_PRICE_USD = VUSD_PACK_PRICE_USD.div(VUSD_PACK_AMOUNT);
const GOLD_PACK_AMOUNT = new library_1.Decimal('100000');
const GOLD_PACK_PRICE_USD = new library_1.Decimal('5');
const GOLD_UNIT_PRICE_USD = GOLD_PACK_PRICE_USD.div(GOLD_PACK_AMOUNT);
/** Cüzdan oluşturma use-case'i. */
const createWallet = async (userId, db = db_1.default) => {
    try {
        logger_1.default.debug('wallet.create.start', { userId });
        const existingWallet = await db.wallet.findUnique({
            where: {
                userId,
            },
        });
        if (existingWallet) {
            logger_1.default.info('wallet.create.exists', { userId });
            return existingWallet;
        }
        const result = await db.wallet.create({
            data: {
                userId,
                usdBalance: BASE_BALANCE,
                pcsBalance: 0,
            },
        });
        logger_1.default.info('wallet.create.success', { walletId: result.id, userId: result.userId });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Wallet');
    }
};
exports.createWallet = createWallet;
/** Cüzdan silme use-case'i. */
const deleteWallet = async (id) => {
    try {
        logger_1.default.debug('wallet.delete.start', { id });
        const result = await db_1.default.wallet.delete({ where: { id } });
        logger_1.default.info('wallet.delete.success', { walletId: result.id });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Wallet');
    }
};
exports.deleteWallet = deleteWallet;
/** Tekil cüzdan sorgusu. */
const getWallet = async (id) => {
    try {
        logger_1.default.debug('wallet.get.start', { id });
        const result = await db_1.default.wallet.findUnique({
            where: { id },
        });
        if (!result)
            throw new error_1.HttpError(404, `Wallet with id: ${id} is not found`);
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Wallet');
    }
};
exports.getWallet = getWallet;
const getWalletByUserId = async (userId) => {
    // ... existing implementation remains same ...
    try {
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        const [wallet, goldStats] = await Promise.all([
            db_1.default.wallet.findUnique({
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
        if (!wallet)
            throw new error_1.HttpError(404, `Wallet for user: ${userId} is not found`);
        const currentUsd = wallet.usdBalance ?? new library_1.Decimal(0);
        const currentGold = goldStats.goldBalance; // Client'ın beklediği net bakiye
        let snapshot = wallet.walletSnapshots[0];
        // Snapshot yoksa, yeni hesaplanan Gold verisiyle oluşturuyoruz
        if (!snapshot) {
            snapshot = await db_1.default.walletSnapshot.create({
                data: {
                    walletId: wallet.id,
                    usdBalance: currentUsd,
                    goldBalance: currentGold, // Hesaplanan net gold
                    pcsBalance: wallet.pcsBalance ?? new library_1.Decimal(0),
                    snapshotDate: todayStart,
                },
            });
            logger_1.default.info('wallet.snapshot.lazy_created', { userId, walletId: wallet.id });
        }
        const btcPriceUsdt = await (0, binance_service_1.getCurrentPrice)('BTCUSDT').catch(() => new library_1.Decimal(0));
        // Toplam USD değeri hesaplama (USD + Gold Değeri)
        const currentTotalUsdValue = currentUsd
            .mul(VUSD_UNIT_PRICE_USD)
            .plus(currentGold.mul(GOLD_UNIT_PRICE_USD));
        let btcBalance = '0';
        if (btcPriceUsdt.gt(0)) {
            const btcDecimal = currentTotalUsdValue
                .div(btcPriceUsdt)
                .toDecimalPlaces(8, library_1.Decimal.ROUND_DOWN);
            btcBalance = btcDecimal.toFixed(8).replace(/\.?0+$/, '');
            if (btcBalance.endsWith('.'))
                btcBalance = btcBalance.slice(0, -1);
        }
        const snapTotalUsdValue = snapshot.usdBalance
            .mul(VUSD_UNIT_PRICE_USD)
            .plus(snapshot.goldBalance.mul(GOLD_UNIT_PRICE_USD));
        // PnL Hesaplamaları
        const totalPnL = calculatePnL(currentTotalUsdValue, snapTotalUsdValue);
        const usdPnL = calculatePnL(currentUsd, snapshot.usdBalance);
        const goldPnL = calculatePnL(currentGold, snapshot.goldBalance);
        // Wallet objesinden eski gold alanlarını (varsa) ve teknik alanları ayıklıyoruz
        const { walletSnapshots, createdAt, updatedAt, 
        // @ts-ignore - Schema'dan silindiğinde hata vermemesi için
        goldBalance: _oldBal, 
        // @ts-ignore
        goldReserved: _oldRes, ...walletData } = wallet;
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
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Wallet');
    }
};
exports.getWalletByUserId = getWalletByUserId;
async function logTransaction(db, walletId, currency, amount, balanceBefore, balanceAfter, meta) {
    await db.walletTransaction.create({
        data: {
            walletId,
            currency,
            amount: new library_1.Decimal(amount),
            balanceBefore,
            balanceAfter,
            type: meta.type,
            referenceId: meta.referenceId,
            referenceType: meta.referenceType,
            description: meta.description,
            meta: meta.meta ?? {},
            status: client_1.WalletTransactionStatus.COMPLETED,
        },
    });
}
async function withDrawFunds(db, cmd, meta) {
    try {
        const { amount, userId, currency, source = 'BALANCE' } = wallet_schema_1.moneyCommandSchema.parse(cmd);
        logger_1.default.debug('wallet.withdraw.start', { amount, userId, currency });
        const field = source === 'BALANCE' ? (0, wallet_utils_1.balanceField)(currency) : (0, wallet_utils_1.reservedField)(currency);
        const wallet = await lockWalletByUserId(db, userId);
        const currentBalance = wallet[field];
        const [ok, ruleErr] = await rules_service_1.rulesService.runRules('wallet.withdraw', {
            currency,
            currentBalance,
            amount,
        });
        if (!ok)
            throw ruleErr;
        const newBalance = currentBalance.minus(amount);
        const updated = await db.wallet.update({
            where: { id: wallet.id },
            data: { [field]: newBalance },
        });
        if (meta) {
            await logTransaction(db, wallet.id, currency, amount, currentBalance, newBalance, meta);
        }
        logger_1.default.info('wallet.withdraw.success', {
            userId,
            currency,
            amount: amount.toString(),
            walletId: updated.id,
        });
        return updated;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Wallet');
    }
}
async function depositFunds(db, cmd, meta) {
    try {
        const { amount, userId, currency, source = 'BALANCE' } = wallet_schema_1.moneyCommandSchema.parse(cmd);
        logger_1.default.debug('wallet.deposit.start', {
            amount: amount.toString?.() ?? String(amount),
            userId,
            currency,
        });
        const field = source === 'BALANCE' ? (0, wallet_utils_1.balanceField)(currency) : (0, wallet_utils_1.reservedField)(currency);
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
        logger_1.default.info('wallet.deposit.success', {
            userId,
            currency,
            amount: amount.toString?.() ?? String(amount),
            walletId: updated.id,
        });
        return updated;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Wallet');
    }
}
const transferOneToOneFunds = async (db, cmd, meta) => {
    try {
        const { amount, fromUserId, toUserId, currency, source = 'BALANCE', } = wallet_schema_1.transferOneToOneCommandSchema.parse(cmd);
        logger_1.default.debug('wallet.transfer.start', {
            amount: amount.toString?.() ?? String(amount),
            fromUserId,
            toUserId,
            currency,
            source,
        });
        // self-transfer: no-op
        if (fromUserId === toUserId) {
            const w = await lockWalletByUserId(db, fromUserId);
            logger_1.default.info('wallet.transfer.noop.self', {
                userId: fromUserId,
                currency,
                amount: amount.toString?.() ?? String(amount),
            });
            return { from: w, to: w };
        }
        // 1) önce para çıkışı
        const from = await withDrawFunds(db, { userId: fromUserId, currency, amount, source }, meta?.from);
        // 2) sonra para girişi
        const to = await depositFunds(db, { userId: toUserId, currency, amount }, meta?.to);
        logger_1.default.info('wallet.transfer.success', {
            currency,
            amount: amount.toString?.() ?? String(amount),
            fromUserId,
            toUserId,
            fromWalletId: from.id,
            toWalletId: to.id,
        });
        return { from, to };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Wallet');
    }
};
exports.transferOneToOneFunds = transferOneToOneFunds;
/**
 * Aktif bakiyeden rezerv alanına aktarır (örn. teklif, işlem tutarı tutmak için)
 */
const reserveFunds = async (db, cmd, meta) => {
    try {
        const { userId, currency, amount } = wallet_schema_1.fundsReservationCommandSchema.parse(cmd);
        logger_1.default.debug('wallet.reserveFunds.start', { userId, currency, amount });
        // Wallet'ı kilitle (SELECT ... FOR UPDATE)
        const wallet = await lockWalletByUserId(db, userId);
        const balField = (0, wallet_utils_1.balanceField)(currency);
        const resField = (0, wallet_utils_1.reservedField)(currency);
        const currentBalance = wallet[balField];
        const currentReserved = wallet[resField];
        if (currentBalance.lt(amount)) {
            const errorCode = currency === 'PCS' ? 'INSUFFICIENT_PCS' : 'INSUFFICIENT_USD';
            throw new error_1.HttpError(409, 'Insufficient funds', undefined, errorCode);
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
        logger_1.default.debug('wallet.reserveFunds.success', {
            userId,
            currency,
            amount: amount.toString?.() ?? String(amount),
            walletId: updated.id,
            wallet: updated,
        });
        return updated;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Wallet.reserveFunds');
    }
};
exports.reserveFunds = reserveFunds;
/**
 * Rezerv edilmiş fonu çözer, aktif bakiyeye geri aktarır
 */
const releaseFunds = async (db, cmd, meta) => {
    try {
        const { userId, currency, amount } = wallet_schema_1.fundsReservationCommandSchema.parse(cmd);
        const wallet = await lockWalletByUserId(db, userId);
        const balField = (0, wallet_utils_1.balanceField)(currency);
        const resField = (0, wallet_utils_1.reservedField)(currency);
        const currentBalance = wallet[balField];
        const currentReserved = wallet[resField];
        if (currentReserved.lt(amount)) {
            throw new error_1.HttpError(400, 'INVALID_RELEASE');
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
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Wallet.releaseFunds');
    }
};
exports.releaseFunds = releaseFunds;
async function lockWalletByUserId(db, userId) {
    // Satırı kilitle (yarış koşullarını engelle)
    await db.$queryRawUnsafe(`SELECT 1 FROM "Wallet" WHERE "userId" = $1 FOR UPDATE`, userId);
    const wallet = await db.wallet.findUnique({ where: { userId } });
    if (!wallet)
        throw new error_1.HttpError(404, `Wallet for user: ${userId} is not found`);
    return wallet;
}
const CHALLENGE_TTL_MIN = 5;
const createSolanaChallenge = async (cmd) => {
    try {
        const { userId, publicKey } = wallet_schema_1.createSolanaChallengeCommandSchema.parse(cmd);
        (0, permission_service_1.ensurePermission)('wallet/OWN_CREATE_SOLANA_CHALLENGE', {
            ownerId: userId,
            allowRoles: ['USER'],
        });
        const appName = 'CryptoHighway';
        const issuedAt = new Date();
        const expiresAt = (0, time_1.nowPlusMinutes)(CHALLENGE_TTL_MIN);
        const nonce = crypto_1.default.randomBytes(12).toString('hex');
        const message = (0, wallet_utils_1.buildChallengeMessage)({
            appName,
            userId,
            publicKey,
            nonce,
            issuedAt,
            expiresAt,
        });
        const created = await db_1.default.$transaction(async (tx) => {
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
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Wallet');
    }
};
exports.createSolanaChallenge = createSolanaChallenge;
async function linkSolanaWallet(cmd) {
    try {
        const { userId, challengeId, publicKey, signature, provider } = wallet_schema_1.linkSolanaWalletCommandSchema.parse(cmd);
        (0, permission_service_1.ensurePermission)('wallet/OWN_LINK_SOLANA_WALLET', { ownerId: userId, allowRoles: ['USER'] });
        const challenge = await db_1.default.walletLinkChallenge.findFirst({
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
            throw new error_1.HttpError(410, 'challenge_expired_or_not_found'); // 410 Gone
        }
        if (challenge.publicKey !== publicKey) {
            throw new error_1.HttpError(400, 'public_key_mismatch');
        }
        const msgBytes = new TextEncoder().encode(challenge.message);
        const sigBytes = Buffer.from(signature, 'base64'); // client base64 gönderdi
        const pubBytes = bs58_1.default.decode(publicKey);
        const ok = tweetnacl_1.default.sign.detached.verify(msgBytes, sigBytes, pubBytes);
        if (!ok) {
            throw new error_1.HttpError(400, 'invalid_signature');
        }
        const now = new Date();
        const result = await db_1.default.$transaction(async (tx) => {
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
                solanaPublicKey: result.solanaPublicKey,
                solanaProvider: result.solanaProvider ?? null,
                solanaLinkStatus: result.solanaLinkStatus,
                solanaLinkedAt: result.solanaLinkedAt ? result.solanaLinkedAt.toISOString() : null,
            },
        };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Wallet');
    }
}
const getUsdWalletLeaderboard = async (opts) => {
    const { cursor, limit } = opts;
    try {
        logger_1.default.debug('wallet.usdLeaderboard.get.start', { cursor, limit });
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        // Sıralama: usdBalance DESC, createdAt DESC (yeni cüzdan önde)
        const orderByRaw = [
            { usdBalance: 'desc' },
            { createdAt: 'desc' },
        ];
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: args => db_1.default.wallet.findMany({
                ...args,
                include: { user: true },
            }),
            where: {},
            orderByRaw,
            cursor,
            limit: take,
            sortCfg: wallet_config_1.WALLET_USD_LEADERBOARD_SORT_CFG,
            cursorDefaults: wallet_config_1.WALLET_USD_LEADERBOARD_CURSOR_DEFAULTS,
            mapRow: row => ({
                id: row.id,
                name: row.user.name ?? null,
                username: row.user.username,
                avatarUrl: row.user.avatarUrl ?? '',
                score: row.usdBalance.toString(),
            }),
        });
        logger_1.default.info('wallet.usdLeaderboard.get.success', { count: result.data.length });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Wallet.usdLeaderboard');
    }
};
exports.getUsdWalletLeaderboard = getUsdWalletLeaderboard;
const calculatePnL = (current, initial) => {
    const diff = current.minus(initial);
    const percentage = initial.isZero()
        ? new library_1.Decimal(0)
        : diff.div(initial).mul(100).toDecimalPlaces(2);
    return {
        amount: diff.toString(),
        percentage: percentage.toNumber(),
    };
};
const calculateUserGoldStats = async (userId) => {
    // Önce GOLD item'ın ID'sini buluyoruz (Ortamlar arası ID farkından etkilenmemek için itemCode kullanıyoruz)
    const goldItem = await db_1.default.item.findUnique({
        where: { itemCode: 'GOLD' },
        select: { id: true },
    });
    if (!goldItem) {
        return {
            goldBalance: new library_1.Decimal(0),
            goldReserved: new library_1.Decimal(0),
        };
    }
    const [userItem, reservationAggregate] = await Promise.all([
        db_1.default.userItem.findUnique({
            where: {
                user_item_unique_user_item: {
                    userId,
                    itemId: goldItem.id,
                    level: 0, // Gold has no level system
                },
            },
            select: { quantity: true },
        }),
        db_1.default.userItemReservation.aggregate({
            where: {
                userId,
                itemId: goldItem.id,
                status: 'ACTIVE',
            },
            _sum: { quantity: true },
        }),
    ]);
    const goldTotal = new library_1.Decimal(userItem?.quantity ?? 0);
    const goldReserved = new library_1.Decimal(reservationAggregate._sum.quantity ?? 0);
    const goldBalance = goldTotal.minus(goldReserved);
    return {
        goldBalance,
        goldReserved,
    };
};
//# sourceMappingURL=wallet.service.js.map