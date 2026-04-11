"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.setStrategyMode = exports.getUsdWalletLeaderboard = exports.setDistribution = exports.setWalletMode = exports.transferBetweenPools = exports.releaseFunds = exports.reserveFunds = exports.transferOneToOneFunds = exports.getWalletByUserId = exports.getWallet = exports.deleteWallet = exports.createWallet = void 0;
exports.withDrawFunds = withDrawFunds;
exports.depositFunds = depositFunds;
exports.forceWithDrawFunds = forceWithDrawFunds;
exports.distributePoolBalances = distributePoolBalances;
const logger_1 = __importDefault(require("../../core/config/logger"));
const wallet_schema_1 = require("./wallet.schema");
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const client_1 = require("@prisma/client");
const db_1 = __importDefault(require("../../core/config/db"));
const wallet_utils_1 = require("./wallet.utils");
const rules_service_1 = require("../../core/services/rules.service");
require("./wallet.rule");
const library_1 = require("@prisma/client/runtime/library");
const keyset_helpers_1 = require("../../utils/keyset-helpers");
const BASE_BALANCE = '3000';
// ────────────────────────────────────────────────────────────────
// Ortak Yardımcılar
// ────────────────────────────────────────────────────────────────
async function lockWalletByUserId(db, userId) {
    await db.$queryRawUnsafe(`SELECT 1 FROM "Wallet" WHERE "userId" = $1 FOR UPDATE`, userId);
    const wallet = await db.wallet.findUnique({ where: { userId } });
    if (!wallet)
        throw new error_1.HttpError(404, `Wallet for user: ${userId} is not found`);
    return wallet;
}
async function lockPoolBalance(db, walletId, pool) {
    await db.$queryRawUnsafe(`SELECT 1 FROM "WalletPoolBalance" WHERE "walletId" = $1 AND "pool" = $2::"WalletPool" FOR UPDATE`, walletId, pool);
    const pb = await db.walletPoolBalance.findUnique({
        where: { walletId_pool: { walletId, pool } },
    });
    if (!pb)
        throw new error_1.HttpError(404, `Pool balance not found: ${pool}`);
    return pb;
}
function getOperationalPool(wallet, pool) {
    return wallet.mode === client_1.WalletMode.CROSS ? 'MAIN' : pool;
}
async function sumWalletPools(db, walletId) {
    const poolBalances = await db.walletPoolBalance.findMany({ where: { walletId } });
    const p1xBalance = poolBalances.reduce((sum, pb) => sum.plus(pb.p1xBalance), new library_1.Decimal(0));
    const p1xReserved = poolBalances.reduce((sum, pb) => sum.plus(pb.p1xReserved), new library_1.Decimal(0));
    return { p1xBalance, p1xReserved };
}
async function logTransaction(db, walletId, amount, balanceBefore, balanceAfter, meta, pool) {
    await db.walletTransaction.create({
        data: {
            walletId,
            currency: 'P1X',
            amount: new library_1.Decimal(amount),
            balanceBefore,
            balanceAfter,
            type: meta.type,
            referenceId: meta.referenceId,
            referenceType: meta.referenceType,
            description: meta.description,
            meta: meta.meta ?? {},
            status: client_1.WalletTransactionStatus.COMPLETED,
            pool: pool ?? null,
        },
    });
}
// ────────────────────────────────────────────────────────────────
// Cüzdan Oluşturma & Silme
// ────────────────────────────────────────────────────────────────
/** Cüzdan oluşturma. 4 adet WalletPoolBalance satırı ve varsayılan dağıtımlar oluşturur. */
const createWallet = async (userId, db = db_1.default) => {
    try {
        logger_1.default.debug('wallet.create.start', { userId });
        const existingWallet = await db.wallet.findUnique({ where: { userId } });
        if (existingWallet) {
            logger_1.default.info('wallet.create.exists', { userId });
            return existingWallet;
        }
        const result = await db.wallet.create({
            data: {
                userId,
                mode: client_1.WalletMode.CROSS,
                distributionType: client_1.WalletDistributionType.MANUAL,
            },
        });
        // 4 havuz bakiyesi oluştur (hepsi 0 başlangıç)
        await db.walletPoolBalance.createMany({
            data: wallet_utils_1.ALL_POOLS.map(pool => ({
                walletId: result.id,
                pool,
                p1xBalance: pool === 'MAIN' ? BASE_BALANCE : 0,
                p1xReserved: 0,
            })),
        });
        // Varsayılan dağıtım: MAIN %100, diğerleri %0
        await db.walletDistribution.createMany({
            data: wallet_utils_1.ALL_POOLS.map(pool => ({
                walletId: result.id,
                pool,
                percentage: pool === 'MAIN' ? 100 : 0,
            })),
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
/** Cüzdan silme. */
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
// ────────────────────────────────────────────────────────────────
// Cüzdan Sorgulama
// ────────────────────────────────────────────────────────────────
/** Tekil cüzdan sorgusu (id ile). */
const getWallet = async (id) => {
    try {
        logger_1.default.debug('wallet.get.start', { id });
        const result = await db_1.default.wallet.findUnique({ where: { id } });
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
/** Kullanıcı ID'si ile cüzdan sorgusu (havuz bakiyeleri + dağıtımlar dahil). */
const getWalletByUserId = async (userId) => {
    try {
        const wallet = await db_1.default.wallet.findUnique({
            where: { userId },
            include: {
                poolBalances: true,
                distributions: true,
            },
        });
        if (!wallet)
            throw new error_1.HttpError(404, `Wallet for user: ${userId} is not found`);
        const p1xBalance = wallet.poolBalances.reduce((sum, pb) => sum.plus(pb.p1xBalance), new library_1.Decimal(0));
        const p1xReserved = wallet.poolBalances.reduce((sum, pb) => sum.plus(pb.p1xReserved), new library_1.Decimal(0));
        return {
            ...wallet,
            p1xBalance,
            p1xReserved,
        };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Wallet');
    }
};
exports.getWalletByUserId = getWalletByUserId;
// ────────────────────────────────────────────────────────────────
// Para Çekme (Withdraw)
// ────────────────────────────────────────────────────────────────
/**
 * Para çekme.
 * CROSS modda: Wallet.p1xBalance üzerinden çalışır (pool yok sayılır).
 * ISOLATED modda: Belirtilen pool'un WalletPoolBalance satırından çeker.
 */
async function withDrawFunds(db, cmd, meta) {
    try {
        const { amount, userId, source, pool } = wallet_schema_1.moneyCommandSchema.parse(cmd);
        logger_1.default.debug('wallet.withdraw.start', { amount, userId, pool });
        const wallet = await lockWalletByUserId(db, userId);
        const operationalPool = getOperationalPool(wallet, pool);
        return await withdrawFromPool(db, wallet, operationalPool, source, amount, meta);
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Wallet');
    }
}
async function withdrawFromPool(db, wallet, pool, source, amount, meta) {
    const pb = await lockPoolBalance(db, wallet.id, pool);
    const field = source === 'BALANCE' ? 'p1xBalance' : 'p1xReserved';
    let actualPool = pool;
    let currentBalance = pb[field];
    if (source === 'RESERVED' && currentBalance.lt(amount) && pool !== 'MAIN') {
        logger_1.default.warn('wallet.withdraw.reserved_fallback', {
            userId: wallet.userId,
            requestedPool: pool,
            amount: amount.toString(),
            poolReserved: currentBalance.toString(),
        });
        const mainPb = await lockPoolBalance(db, wallet.id, 'MAIN');
        if (mainPb.p1xReserved.gte(amount)) {
            actualPool = 'MAIN';
            currentBalance = mainPb.p1xReserved;
        }
    }
    const [ok, ruleErr] = await rules_service_1.rulesService.runRules('wallet.withdraw', {
        currentBalance,
        amount,
    });
    if (!ok)
        throw ruleErr;
    const newBalance = currentBalance.minus(amount);
    await db.walletPoolBalance.update({
        where: { walletId_pool: { walletId: wallet.id, pool: actualPool } },
        data: { [field]: newBalance },
    });
    // Dual-write: keep Wallet.p1xBalance/p1xReserved in sync
    await db.wallet.update({
        where: { id: wallet.id },
        data: { [field]: { decrement: amount } },
    });
    if (meta) {
        await logTransaction(db, wallet.id, amount, currentBalance, newBalance, meta, actualPool);
    }
    if (wallet.mode === client_1.WalletMode.ISOLATED && wallet.distributionType === client_1.WalletDistributionType.AUTOMATIC) {
        await distributePoolBalances(db, wallet.id);
    }
    logger_1.default.info('wallet.withdraw.pool.success', {
        userId: wallet.userId,
        pool: actualPool,
        amount: amount.toString(),
    });
    return wallet;
}
async function depositFunds(db, cmd, meta) {
    try {
        const { amount, userId, source, pool } = wallet_schema_1.moneyCommandSchema.parse(cmd);
        logger_1.default.debug('wallet.deposit.start', {
            amount: amount.toString(),
            userId,
            pool,
        });
        const wallet = await lockWalletByUserId(db, userId);
        const operationalPool = getOperationalPool(wallet, pool);
        return await depositToPool(db, wallet, operationalPool, source, amount, meta);
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Wallet');
    }
}
async function depositToPool(db, wallet, pool, source, amount, meta) {
    const pb = await lockPoolBalance(db, wallet.id, pool);
    const field = source === 'BALANCE' ? 'p1xBalance' : 'p1xReserved';
    const currentBalance = pb[field];
    const newBalance = currentBalance.plus(amount);
    await db.walletPoolBalance.update({
        where: { walletId_pool: { walletId: wallet.id, pool } },
        data: { [field]: newBalance },
    });
    // Dual-write: keep Wallet.p1xBalance/p1xReserved in sync
    await db.wallet.update({
        where: { id: wallet.id },
        data: { [field]: { increment: amount } },
    });
    if (meta) {
        await logTransaction(db, wallet.id, amount, currentBalance, newBalance, meta, pool);
    }
    if (wallet.mode === client_1.WalletMode.ISOLATED && wallet.distributionType === client_1.WalletDistributionType.AUTOMATIC) {
        await distributePoolBalances(db, wallet.id);
    }
    logger_1.default.info('wallet.deposit.pool.success', {
        userId: wallet.userId,
        pool,
        amount: amount.toString(),
    });
    return wallet;
}
const transferOneToOneFunds = async (db, cmd, meta) => {
    try {
        const { amount, fromUserId, toUserId, source } = wallet_schema_1.transferOneToOneCommandSchema.parse(cmd);
        logger_1.default.debug('wallet.transfer.start', {
            amount: amount.toString(),
            fromUserId,
            toUserId,
            source,
        });
        if (fromUserId === toUserId) {
            const w = await lockWalletByUserId(db, fromUserId);
            logger_1.default.info('wallet.transfer.noop.self', {
                userId: fromUserId,
                amount: amount.toString(),
            });
            return { from: w, to: w };
        }
        const from = await withDrawFunds(db, { userId: fromUserId, amount, source }, meta?.from);
        const to = await depositFunds(db, { userId: toUserId, amount }, meta?.to);
        logger_1.default.info('wallet.transfer.success', {
            amount: amount.toString(),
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
// ────────────────────────────────────────────────────────────────
// Fon Rezervasyon & Serbest Bırakma
// ────────────────────────────────────────────────────────────────
/**
 * Aktif bakiyeden rezerv alanına aktarır.
 * CROSS modda: Wallet alanları üzerinden çalışır.
 * ISOLATED modda: Belirtilen pool'un WalletPoolBalance satırını kullanır.
 */
const reserveFunds = async (db, cmd, meta) => {
    try {
        const { userId, amount, pool } = wallet_schema_1.fundsReservationCommandSchema.parse(cmd);
        logger_1.default.debug('wallet.reserveFunds.start', { userId, amount, pool });
        const wallet = await lockWalletByUserId(db, userId);
        const operationalPool = getOperationalPool(wallet, pool);
        return await reserveFromPool(db, wallet, operationalPool, amount, meta);
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Wallet.reserveFunds');
    }
};
exports.reserveFunds = reserveFunds;
async function reserveFromPool(db, wallet, pool, amount, meta) {
    const pb = await lockPoolBalance(db, wallet.id, pool);
    const currentBalance = pb.p1xBalance;
    const currentReserved = pb.p1xReserved;
    if (currentBalance.lt(amount)) {
        throw new error_1.HttpError(409, 'Insufficient funds', undefined, 'INSUFFICIENT_USD');
    }
    const newBalance = currentBalance.minus(amount);
    const newReserved = currentReserved.plus(amount);
    await db.walletPoolBalance.update({
        where: { walletId_pool: { walletId: wallet.id, pool } },
        data: {
            p1xBalance: newBalance,
            p1xReserved: newReserved,
        },
    });
    if (meta) {
        await logTransaction(db, wallet.id, amount, currentBalance, newBalance, meta, pool);
    }
    if (wallet.mode === client_1.WalletMode.ISOLATED && wallet.distributionType === client_1.WalletDistributionType.AUTOMATIC) {
        await distributePoolBalances(db, wallet.id);
    }
    logger_1.default.debug('wallet.reserveFunds.pool.success', {
        userId: wallet.userId,
        pool,
        amount: amount.toString(),
    });
    return wallet;
}
const releaseFunds = async (db, cmd, meta) => {
    try {
        const { userId, amount, pool } = wallet_schema_1.fundsReservationCommandSchema.parse(cmd);
        const wallet = await lockWalletByUserId(db, userId);
        const operationalPool = getOperationalPool(wallet, pool);
        return await releaseToPool(db, wallet, operationalPool, amount, meta);
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Wallet.releaseFunds');
    }
};
exports.releaseFunds = releaseFunds;
async function releaseToPool(db, wallet, pool, amount, meta) {
    const pb = await lockPoolBalance(db, wallet.id, pool);
    if (pb.p1xReserved.lt(amount) && pool !== 'MAIN') {
        logger_1.default.warn('wallet.release.pool_fallback', {
            userId: wallet.userId,
            requestedPool: pool,
            amount: amount.toString(),
            poolReserved: pb.p1xReserved.toString(),
        });
        const mainPb = await lockPoolBalance(db, wallet.id, 'MAIN');
        if (mainPb.p1xReserved.gte(amount)) {
            const newBalance = mainPb.p1xBalance.plus(amount);
            const newReserved = mainPb.p1xReserved.minus(amount);
            await db.walletPoolBalance.update({
                where: { walletId_pool: { walletId: wallet.id, pool: 'MAIN' } },
                data: { p1xBalance: newBalance, p1xReserved: newReserved },
            });
            if (meta) {
                await logTransaction(db, wallet.id, amount, mainPb.p1xBalance, newBalance, meta, 'MAIN');
            }
            if (wallet.mode === client_1.WalletMode.ISOLATED && wallet.distributionType === client_1.WalletDistributionType.AUTOMATIC) {
                await distributePoolBalances(db, wallet.id);
            }
            return wallet;
        }
        throw new error_1.HttpError(400, 'INVALID_RELEASE');
    }
    if (pb.p1xReserved.lt(amount)) {
        throw new error_1.HttpError(400, 'INVALID_RELEASE');
    }
    const newBalance = pb.p1xBalance.plus(amount);
    const newReserved = pb.p1xReserved.minus(amount);
    await db.walletPoolBalance.update({
        where: { walletId_pool: { walletId: wallet.id, pool } },
        data: {
            p1xBalance: newBalance,
            p1xReserved: newReserved,
        },
    });
    if (meta) {
        await logTransaction(db, wallet.id, amount, pb.p1xBalance, newBalance, meta, pool);
    }
    if (wallet.mode === client_1.WalletMode.ISOLATED && wallet.distributionType === client_1.WalletDistributionType.AUTOMATIC) {
        await distributePoolBalances(db, wallet.id);
    }
    return wallet;
}
/**
 * Sistem operasyonları için kural kontrolü yapmadan zorla bakiye düşer.
 * Negatif bakiyeye izin verir (ör: refund chargeback).
 */
async function forceWithDrawFunds(db, cmd, meta) {
    const amount = new library_1.Decimal(cmd.amount);
    if (amount.lte(0)) {
        throw new error_1.HttpError(400, 'Amount must be greater than 0');
    }
    const source = cmd.source ?? 'BALANCE';
    const pool = cmd.pool ?? 'MAIN';
    const wallet = await lockWalletByUserId(db, cmd.userId);
    const operationalPool = getOperationalPool(wallet, pool);
    const pb = await lockPoolBalance(db, wallet.id, operationalPool);
    const field = source === 'BALANCE' ? 'p1xBalance' : 'p1xReserved';
    const currentBalance = pb[field];
    const newBalance = currentBalance.minus(amount);
    await db.walletPoolBalance.update({
        where: { walletId_pool: { walletId: wallet.id, pool: operationalPool } },
        data: { [field]: newBalance },
    });
    if (meta) {
        await logTransaction(db, wallet.id, amount, currentBalance, newBalance, meta, operationalPool);
    }
    logger_1.default.info('wallet.forceWithdraw.pool.success', {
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
const transferBetweenPools = async (db, cmd) => {
    try {
        const { userId, amount, fromPool, toPool } = wallet_schema_1.poolTransferCommandSchema.parse(cmd);
        logger_1.default.debug('wallet.poolTransfer.start', { userId, amount, fromPool, toPool });
        if (fromPool === toPool) {
            throw new error_1.HttpError(400, 'Cannot transfer to the same pool', undefined, 'SAME_POOL');
        }
        const wallet = await lockWalletByUserId(db, userId);
        if (wallet.mode !== client_1.WalletMode.ISOLATED) {
            throw new error_1.HttpError(400, 'Pool transfer only available in ISOLATED mode', undefined, 'NOT_ISOLATED');
        }
        if (wallet.distributionType === client_1.WalletDistributionType.AUTOMATIC) {
            throw new error_1.HttpError(400, 'Pool transfer is not allowed in AUTOMATIC distribution mode', undefined, 'AUTO_MODE_POOL_TRANSFER_FORBIDDEN');
        }
        // Kaynak havuzdan çek
        const sourcePb = await lockPoolBalance(db, wallet.id, fromPool);
        const sourceBalance = sourcePb.p1xBalance;
        if (sourceBalance.lt(amount)) {
            throw new error_1.HttpError(409, 'Insufficient pool balance', undefined, 'INSUFFICIENT_USD');
        }
        await db.walletPoolBalance.update({
            where: { walletId_pool: { walletId: wallet.id, pool: fromPool } },
            data: { p1xBalance: sourceBalance.minus(amount) },
        });
        // Hedef havuza ekle
        const targetPb = await lockPoolBalance(db, wallet.id, toPool);
        const targetBalance = targetPb.p1xBalance;
        await db.walletPoolBalance.update({
            where: { walletId_pool: { walletId: wallet.id, pool: toPool } },
            data: { p1xBalance: targetBalance.plus(amount) },
        });
        // Transaction log
        await logTransaction(db, wallet.id, amount, sourceBalance, sourceBalance.minus(amount), {
            type: client_1.WalletTransactionType.POOL_TRANSFER,
            description: `Pool transfer: ${fromPool} → ${toPool}`,
            meta: { fromPool, toPool },
        }, fromPool);
        logger_1.default.info('wallet.poolTransfer.success', {
            userId,
            amount: amount.toString(),
            fromPool,
            toPool,
        });
        return { fromPool, toPool, amount: amount.toString() };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Wallet.poolTransfer');
    }
};
exports.transferBetweenPools = transferBetweenPools;
// ────────────────────────────────────────────────────────────────
// Otomatik Dağıtım Motoru
// ────────────────────────────────────────────────────────────────
/**
 * Tüm havuzların toplam serbest USD bakiyesini yüzdelere göre yeniden dağıtır.
 * Sadece ISOLATED + AUTOMATIC modda anlamlıdır.
 * Reserved bakiyelere dokunmaz, sadece p1xBalance'ları yeniden bölüştürür.
 */
async function distributePoolBalances(db, walletId) {
    const distributions = await db.walletDistribution.findMany({
        where: { walletId },
    });
    if (!distributions.length)
        return;
    const poolBalances = await db.walletPoolBalance.findMany({
        where: { walletId },
    });
    // Toplam serbest bakiyeyi hesapla (tüm havuzların p1xBalance toplamı)
    const totalFreeBalance = poolBalances.reduce((sum, pb) => sum.plus(pb.p1xBalance), new library_1.Decimal(0));
    // Her havuza hedef bakiyeyi hesapla
    for (const dist of distributions) {
        const targetBalance = totalFreeBalance.mul(dist.percentage).div(100).floor();
        await db.walletPoolBalance.update({
            where: { walletId_pool: { walletId, pool: dist.pool } },
            data: { p1xBalance: targetBalance },
        });
    }
    logger_1.default.debug('wallet.distribute.success', {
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
const setWalletMode = async (userId, mode, distributionType) => {
    try {
        logger_1.default.debug('wallet.setMode.start', { userId, mode, distributionType });
        return await db_1.default.$transaction(async (tx) => {
            const wallet = await lockWalletByUserId(tx, userId);
            const nextDistributionType = mode === client_1.WalletMode.CROSS
                ? client_1.WalletDistributionType.MANUAL
                : (distributionType ?? wallet.distributionType);
            if (wallet.mode === mode && wallet.distributionType === nextDistributionType) {
                return wallet;
            }
            const totals = await sumWalletPools(tx, wallet.id);
            if (wallet.mode === client_1.WalletMode.CROSS && mode === client_1.WalletMode.ISOLATED && totals.p1xReserved.gt(0)) {
                logger_1.default.warn('wallet.setMode.active_reserves', {
                    userId,
                    totalReserved: totals.p1xReserved.toString(),
                });
            }
            await tx.walletPoolBalance.update({
                where: { walletId_pool: { walletId: wallet.id, pool: 'MAIN' } },
                data: {
                    p1xBalance: totals.p1xBalance,
                    p1xReserved: totals.p1xReserved,
                },
            });
            for (const pool of ['ACTIVITY', 'TERMINAL', 'MARKET']) {
                await tx.walletPoolBalance.update({
                    where: { walletId_pool: { walletId: wallet.id, pool } },
                    data: { p1xBalance: 0, p1xReserved: 0 },
                });
            }
            const updated = await tx.wallet.update({
                where: { id: wallet.id },
                data: {
                    mode,
                    distributionType: nextDistributionType,
                },
            });
            if (mode === client_1.WalletMode.ISOLATED && nextDistributionType === client_1.WalletDistributionType.AUTOMATIC) {
                await distributePoolBalances(tx, wallet.id);
            }
            logger_1.default.info('wallet.setMode.success', {
                userId,
                mode,
                distributionType: updated.distributionType,
            });
            return updated;
        });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Wallet.setMode');
    }
};
exports.setWalletMode = setWalletMode;
const setDistribution = async (userId, distributions) => {
    try {
        logger_1.default.debug('wallet.setDistribution.start', { userId, distributions });
        const total = distributions.reduce((sum, d) => sum + d.percentage, 0);
        if (total !== 100) {
            throw new error_1.HttpError(400, 'Distribution percentages must sum to 100');
        }
        return await db_1.default.$transaction(async (tx) => {
            const wallet = await lockWalletByUserId(tx, userId);
            if (wallet.mode !== client_1.WalletMode.ISOLATED) {
                throw new error_1.HttpError(400, 'Distribution is only available in ISOLATED mode');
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
            logger_1.default.info('wallet.setDistribution.success', { userId });
            return { distributions };
        });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Wallet.setDistribution');
    }
};
exports.setDistribution = setDistribution;
// ────────────────────────────────────────────────────────────────
// Leaderboard
// ────────────────────────────────────────────────────────────────
const getUsdWalletLeaderboard = async (opts) => {
    const { cursor, limit } = opts;
    try {
        logger_1.default.debug('wallet.p1xLeaderboard.get.start', { cursor, limit });
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const decoded = (0, keyset_helpers_1.decodeCursor)(cursor);
        let cursorWhere = client_1.Prisma.empty;
        if (decoded?.score && decoded?.createdAt && decoded?.id) {
            const score = new library_1.Decimal(decoded.score);
            const createdAt = new Date(decoded.createdAt);
            if (!Number.isNaN(createdAt.getTime())) {
                cursorWhere = client_1.Prisma.sql `
          AND (
            pb.total_p1x_balance < ${score}
            OR (
              pb.total_p1x_balance = ${score}
              AND (
                w."createdAt" < ${createdAt}
                OR (w."createdAt" = ${createdAt} AND w.id < ${decoded.id})
              )
            )
          )
        `;
            }
        }
        const rows = await db_1.default.$queryRaw(client_1.Prisma.sql `
      WITH pb AS (
        SELECT
          "walletId",
          COALESCE(SUM("p1xBalance"), 0)::numeric AS total_p1x_balance
        FROM "WalletPoolBalance"
        GROUP BY "walletId"
      )
      SELECT
        w.id,
        w."createdAt",
        u.username,
        u.name,
        u."avatarUrl" AS "avatarUrl",
        COALESCE(pb.total_p1x_balance, 0)::numeric AS score
      FROM "Wallet" w
      JOIN "User" u ON u.id = w."userId"
      LEFT JOIN pb ON pb."walletId" = w.id
      WHERE 1 = 1
      ${cursorWhere}
      ORDER BY score DESC, w."createdAt" DESC, w.id DESC
      LIMIT ${take}
    `);
        const data = rows.map(row => ({
            id: row.id,
            name: row.name ?? null,
            username: row.username,
            avatarUrl: row.avatarUrl ?? '',
            score: row.score.toString(),
        }));
        const last = rows[rows.length - 1];
        const nextCursor = last
            ? (0, keyset_helpers_1.encodeCursor)({
                score: last.score.toString(),
                createdAt: last.createdAt.toISOString(),
                id: last.id,
            })
            : undefined;
        const result = { data, cursor: nextCursor, limit: take };
        logger_1.default.info('wallet.p1xLeaderboard.get.success', { count: result.data.length });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Wallet.p1xLeaderboard');
    }
};
exports.getUsdWalletLeaderboard = getUsdWalletLeaderboard;
// ────────────────────────────────────────────────────────────────
// PnL Hesaplamaları
// ────────────────────────────────────────────────────────────────
// ────────────────────────────────────────────────────────────────
// Strategy Mode (Barbell Toggle)
// ────────────────────────────────────────────────────────────────
/**
 * Sets the wallet strategy mode (BARBELL or MISSION_FOLLOW).
 *
 * BARBELL (toggle ON): Manual market trading allowed within 10% risk cap.
 * MISSION_FOLLOW (toggle OFF): Manual trading blocked — all non-signal positions auto-closed.
 *
 * @param userId - User ID
 * @param mode - Target strategy mode
 */
const setStrategyMode = async (userId, mode) => {
    try {
        logger_1.default.info('wallet.setStrategyMode.start', { userId, mode });
        const wallet = await db_1.default.wallet.findUnique({ where: { userId } });
        if (!wallet)
            throw new error_1.HttpError(404, `Wallet for user: ${userId} is not found`);
        if (wallet.strategyMode === mode) {
            logger_1.default.info('wallet.setStrategyMode.noop', { userId, mode });
            return wallet;
        }
        // When switching to MISSION_FOLLOW, close all non-signal open positions
        if (mode === 'MISSION_FOLLOW') {
            const { closeAllActiveMissions } = await Promise.resolve().then(() => __importStar(require('../leverage/activeMission/activeMission.service')));
            // Close positions that are NOT from signal (e.g., MARKETPLACE source)
            const openNonSignalPositions = await db_1.default.activeMission.findMany({
                where: {
                    userId,
                    status: 'OPEN',
                    source: { not: 'MISSION' },
                },
            });
            if (openNonSignalPositions.length > 0) {
                await closeAllActiveMissions(userId);
                logger_1.default.info('wallet.setStrategyMode.closedMarketPositions', {
                    userId,
                    closed: openNonSignalPositions.length,
                });
            }
        }
        const updated = await db_1.default.wallet.update({
            where: { userId },
            data: { strategyMode: mode },
        });
        logger_1.default.info('wallet.setStrategyMode.success', { userId, mode });
        return updated;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Wallet.setStrategyMode');
    }
};
exports.setStrategyMode = setStrategyMode;
//# sourceMappingURL=wallet.service.js.map