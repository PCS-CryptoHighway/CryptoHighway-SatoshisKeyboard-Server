"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.scanExpiredGracePeriodsAndSuspend = exports.getRefund = exports.listRefunds = exports.processGoogleRefund = exports.processRefund = exports.REFUND_GRACE_PERIOD_DAYS = void 0;
const db_1 = __importDefault(require("../../core/config/db"));
const logger_1 = __importDefault(require("../../core/config/logger"));
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const client_1 = require("@prisma/client");
const library_1 = require("@prisma/client/runtime/library");
const permission_service_1 = require("../../core/services/permission.service");
const memoryCore_service_1 = require("../memoryCore/memoryCore.service");
/**
 * 7-gün grace periyotlu refund sistemi.
 *
 * Akış:
 * 1. Bakiye/item kontrolü YAPMA — direkt decrement et (Apple/Google kuralı).
 * 2. Decrement sonucu negatif ise: Refund kaydında `resultedInSuspension=true` işaretle,
 *    log kaydı düşür. Kullanıcı HEMEN suspend edilmez — 7 gün grace tanınır.
 * 3. Grace süresi bitmiş ve hâlâ negatifse `scanExpiredGracePeriodsAndSuspend`
 *    (scheduler günde bir kez çağırır) o zaman suspend eder.
 *
 * Why: Tek bir refund anında hesabı kilitlemek legit kullanıcıya ölçüsüz zarar verir.
 * Grace süresi, kullanıcının durumu fark edip top-up yapması veya oyun içinde kazanç
 * yoluyla bakiyeyi toparlaması için alan verir.
 */
exports.REFUND_GRACE_PERIOD_DAYS = 7;
const REFUND_GRACE_PERIOD_MS = exports.REFUND_GRACE_PERIOD_DAYS * 24 * 60 * 60 * 1000;
const processRefund = async (cmd) => {
    try {
        (0, permission_service_1.ensurePermission)('refund/PROCESS', { allowRoles: ['ADMIN', 'SERVICE'] });
        logger_1.default.info('refund.process.start', { purchaseId: cmd.purchaseId, reason: cmd.reason });
        // 1. Purchase'ı bul
        const purchase = await db_1.default.purchase.findUnique({
            where: { id: cmd.purchaseId },
            include: {
                topup: true,
                caravanItem: {
                    include: { item: true },
                },
                refund: true,
            },
        });
        if (!purchase) {
            throw new error_1.HttpError(404, 'Purchase not found', { purchaseId: cmd.purchaseId });
        }
        // Zaten refund edilmiş mi?
        if (purchase.refund) {
            throw new error_1.HttpError(409, 'Purchase already refunded', {
                purchaseId: cmd.purchaseId,
                refundId: purchase.refund.id,
            });
        }
        if (purchase.status === client_1.PurchaseStatus.REFUNDED) {
            throw new error_1.HttpError(409, 'Purchase already marked as refunded');
        }
        // 2. Transaction içinde Zero Tolerance refund işlemi
        const result = await db_1.default.$transaction(async (tx) => {
            let resultedInSuspension = false;
            let balanceAfterRefund;
            let quantityAfterRefund;
            let refundAmount;
            let refundCurrency;
            let refundItemId;
            if (purchase.type === client_1.PurchaseType.TOPUP && purchase.topup) {
                // TOPUP Refund: Decrement memoryCore balance
                const { amount, currency } = purchase.topup;
                refundAmount = amount;
                refundCurrency = currency;
                const memoryCore = await tx.memoryCore.findUnique({
                    where: { userId: purchase.userId },
                    include: { poolBalances: true },
                });
                if (!memoryCore) {
                    throw new error_1.HttpError(404, 'User memoryCore not found');
                }
                const currentBalance = memoryCore.poolBalances.reduce((sum, pb) => sum.plus(pb.p1xBalance), new library_1.Decimal(0));
                const newBalance = currentBalance.minus(amount);
                balanceAfterRefund = newBalance;
                await (0, memoryCore_service_1.forceWithDrawFunds)(tx, {
                    userId: purchase.userId,
                    amount,
                    source: 'BALANCE',
                    pool: 'MAIN',
                }, {
                    type: 'ADJUSTMENT',
                    referenceId: purchase.id,
                    referenceType: 'PURCHASE',
                    description: `Refund TOPUP (${cmd.reason})`,
                    meta: { reason: cmd.reason, provider: purchase.provider },
                });
                logger_1.default.info('refund.topup.decremented', {
                    userId: purchase.userId,
                    currency,
                    amount: amount.toString(),
                    previousBalance: currentBalance.toString(),
                    newBalance: newBalance.toString(),
                });
                // Negatif bakiye → grace dönemi başlar (hemen suspend edilmez)
                if (newBalance.lt(0)) {
                    resultedInSuspension = true; // "this refund put user into grace" flag'i
                    const graceEndsAt = new Date(Date.now() + REFUND_GRACE_PERIOD_MS);
                    logger_1.default.info('refund.balance.negative.graceStarted', {
                        userId: purchase.userId,
                        balance: newBalance.toString(),
                        graceEndsAt: graceEndsAt.toISOString(),
                    });
                }
            }
            else if (purchase.type === client_1.PurchaseType.ITEM && purchase.caravanItem) {
                // ITEM Refund: Decrement UserItem quantity
                refundItemId = purchase.caravanItem.itemId;
                const userItem = await tx.userItem.findUnique({
                    where: {
                        user_item_unique_user_item: {
                            userId: purchase.userId,
                            itemId: refundItemId,
                            level: 0, // Refunded items from Caravan are always level 0
                        },
                    },
                });
                let newQuantity;
                if (userItem) {
                    // Var olan item'dan düş
                    newQuantity = userItem.quantity - 1;
                    quantityAfterRefund = newQuantity;
                    await tx.userItem.update({
                        where: { id: userItem.id },
                        data: { quantity: newQuantity },
                    });
                    logger_1.default.info('refund.item.decremented', {
                        userId: purchase.userId,
                        itemId: refundItemId,
                        previousQuantity: userItem.quantity,
                        newQuantity,
                    });
                }
                else {
                    // UserItem hiç yok → -1 olarak oluştur
                    newQuantity = -1;
                    quantityAfterRefund = newQuantity;
                    await tx.userItem.create({
                        data: {
                            userId: purchase.userId,
                            itemId: refundItemId,
                            quantity: newQuantity,
                        },
                    });
                    logger_1.default.info('refund.item.created_negative', {
                        userId: purchase.userId,
                        itemId: refundItemId,
                        quantity: newQuantity,
                    });
                }
                // Negatif quantity → grace dönemi başlar (hemen suspend edilmez)
                if (newQuantity < 0) {
                    resultedInSuspension = true; // "this refund put user into grace" flag'i
                    const graceEndsAt = new Date(Date.now() + REFUND_GRACE_PERIOD_MS);
                    logger_1.default.info('refund.itemQuantity.negative.graceStarted', {
                        userId: purchase.userId,
                        itemId: refundItemId,
                        quantity: newQuantity,
                        graceEndsAt: graceEndsAt.toISOString(),
                    });
                }
            }
            // 3. Refund kaydı oluştur
            const refund = await tx.refund.create({
                data: {
                    purchaseId: purchase.id,
                    userId: purchase.userId,
                    type: purchase.type,
                    reason: cmd.reason,
                    amount: refundAmount,
                    currency: refundCurrency,
                    itemId: refundItemId,
                    itemQuantity: 1,
                    resultedInSuspension,
                    balanceAfterRefund,
                    quantityAfterRefund,
                    googleOrderId: cmd.googleOrderId,
                    notificationType: cmd.notificationType,
                },
            });
            // 4. Purchase status'ü güncelle
            await tx.purchase.update({
                where: { id: purchase.id },
                data: { status: client_1.PurchaseStatus.REFUNDED },
            });
            return {
                refundId: refund.id,
                purchaseId: purchase.id,
                userId: purchase.userId,
                type: purchase.type,
                resultedInSuspension,
                balanceAfterRefund: balanceAfterRefund?.toString(),
                quantityAfterRefund,
            };
        });
        logger_1.default.info('refund.process.success', result);
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Refund');
    }
};
exports.processRefund = processRefund;
/**
 * Google Play RTDN'den gelen purchaseToken ile refund işlemi
 */
const processGoogleRefund = async (purchaseToken, productId, orderId, notificationType) => {
    try {
        logger_1.default.info('refund.google.start', { purchaseToken, productId, orderId, notificationType });
        // Purchase'ı transactionId veya originalTransactionId ile bul
        const purchase = await db_1.default.purchase.findFirst({
            where: {
                provider: client_1.PaymentProvider.GOOGLE,
                OR: [
                    { transactionId: purchaseToken },
                    { originalTransactionId: purchaseToken },
                    { transactionId: orderId },
                ],
            },
        });
        if (!purchase) {
            logger_1.default.warn('refund.google.purchase_not_found', { purchaseToken, orderId });
            return null;
        }
        return (0, exports.processRefund)({
            purchaseId: purchase.id,
            reason: client_1.RefundReason.GOOGLE_VOIDED,
            googleOrderId: orderId,
            notificationType,
        });
    }
    catch (error) {
        logger_1.default.error('refund.google.error', { error, purchaseToken, orderId });
        throw error;
    }
};
exports.processGoogleRefund = processGoogleRefund;
/**
 * Refund kayıtlarını listele (Admin)
 */
const listRefunds = async (opts) => {
    try {
        (0, permission_service_1.ensurePermission)('refund/QUERY', { allowRoles: ['ADMIN'] });
        const refunds = await db_1.default.refund.findMany({
            take: opts.take ?? 50,
            ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
            orderBy: { createdAt: 'desc' },
            include: {
                user: {
                    select: { id: true, username: true, email: true, isSuspended: true },
                },
                purchase: {
                    select: { id: true, type: true, provider: true, transactionId: true },
                },
            },
        });
        return refunds;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Refund');
    }
};
exports.listRefunds = listRefunds;
/**
 * Tek refund kaydı getir
 */
const getRefund = async (id) => {
    try {
        (0, permission_service_1.ensurePermission)('refund/READ', { allowRoles: ['ADMIN'] });
        const refund = await db_1.default.refund.findUnique({
            where: { id },
            include: {
                user: {
                    select: { id: true, username: true, email: true, isSuspended: true, suspendedAt: true },
                },
                purchase: true,
            },
        });
        if (!refund) {
            throw new error_1.HttpError(404, 'Refund not found');
        }
        return refund;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Refund');
    }
};
exports.getRefund = getRefund;
// ---- Grace period scan ----
/**
 * Refund sonrası kullanıcının hâlâ negatif durumda olup olmadığını döndürür.
 * - TOPUP refund: memoryCore toplam p1xBalance < 0 mı?
 * - ITEM refund: ilgili item quantity < 0 olan userItem var mı?
 */
async function isUserStillNegative(userId, refund) {
    if (refund.type === client_1.PurchaseType.TOPUP) {
        const memoryCore = await db_1.default.memoryCore.findUnique({
            where: { userId },
            include: { poolBalances: true },
        });
        if (!memoryCore)
            return false;
        const total = memoryCore.poolBalances.reduce((sum, pb) => sum.plus(pb.p1xBalance), new library_1.Decimal(0));
        return total.lt(0);
    }
    if (refund.type === client_1.PurchaseType.ITEM && refund.itemId) {
        const negativeItem = await db_1.default.userItem.findFirst({
            where: { userId, itemId: refund.itemId, quantity: { lt: 0 } },
        });
        return negativeItem != null;
    }
    return false;
}
/**
 * Grace süresi dolmuş ve hâlâ negatif durumda olan kullanıcıları tarar,
 * durumları düzeltilmemişse suspend eder.
 *
 * Scheduler tarafından günde bir çağrılır (refund.grace.scan cron).
 * Returns: ele alınan refund sayısı + sonuç kırılımı.
 */
const scanExpiredGracePeriodsAndSuspend = async () => {
    const cutoff = new Date(Date.now() - REFUND_GRACE_PERIOD_MS);
    const expiredRefunds = await db_1.default.refund.findMany({
        where: {
            resultedInSuspension: true,
            createdAt: { lt: cutoff },
        },
        include: {
            user: { select: { id: true, isSuspended: true } },
        },
    });
    let suspended = 0;
    let recovered = 0;
    for (const refund of expiredRefunds) {
        if (refund.user.isSuspended) {
            continue; // Başka bir yolla zaten suspend olmuş, atla
        }
        const stillNegative = await isUserStillNegative(refund.userId, {
            type: refund.type,
            itemId: refund.itemId,
        });
        if (stillNegative) {
            await db_1.default.user.update({
                where: { id: refund.userId },
                data: {
                    isSuspended: true,
                    suspendedAt: new Date(),
                },
            });
            logger_1.default.warn('refund.grace.expired.suspended', {
                userId: refund.userId,
                refundId: refund.id,
                refundCreatedAt: refund.createdAt.toISOString(),
            });
            suspended += 1;
        }
        else {
            logger_1.default.info('refund.grace.expired.recovered', {
                userId: refund.userId,
                refundId: refund.id,
            });
            recovered += 1;
        }
    }
    return { scanned: expiredRefunds.length, suspended, recovered };
};
exports.scanExpiredGracePeriodsAndSuspend = scanExpiredGracePeriodsAndSuspend;
//# sourceMappingURL=refund.service.js.map