"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.processGoogleWebhook = exports.processAppleWebhook = void 0;
exports.getUserActiveSubscription = getUserActiveSubscription;
exports.hasActiveSubscription = hasActiveSubscription;
exports.getUserSubscriptions = getUserSubscriptions;
const client_1 = require("@prisma/client");
const app_store_server_library_1 = require("@apple/app-store-server-library");
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const db_1 = __importDefault(require("../../core/config/db"));
const store_provider_1 = __importDefault(require("../store-provider"));
const apple_jws_verifier_1 = require("../store-provider/apple.jws-verifier");
const logger_1 = __importDefault(require("../../core/config/logger"));
const subscription_grant_service_1 = require("./grant/subscription-grant.service");
/**
 * monthIndex = startsAt'tan bu yana tam takvim ayı sayısı.
 * DID_RENEW için deterministic → Apple webhook replay edilirse aynı değer döner,
 * SubscriptionGrantLog(subscriptionId, MONTHLY_RENEWAL, monthIndex) idempotency hit.
 */
function computeMonthIndex(startsAt, now) {
    const months = (now.getFullYear() - startsAt.getFullYear()) * 12 + (now.getMonth() - startsAt.getMonth());
    return Math.max(1, months);
}
/**
 * DID_RENEW / SUBSCRIBED sonrası monthly tier grant'ı uygular. Idempotent.
 */
async function applyMonthlyGrantForOriginalTx(originalTransactionId, at = new Date()) {
    const sub = await db_1.default.userSubscription.findUnique({
        where: { originalTransactionId },
        include: { subscriptionPlan: true },
    });
    if (!sub || !sub.subscriptionPlan) {
        logger_1.default.warn('[apple-webhook] monthly grant skipped — subscription not found', {
            originalTransactionId,
        });
        return;
    }
    const tierLevel = sub.subscriptionPlan.tierLevel;
    if (tierLevel < 1 || tierLevel > 4) {
        logger_1.default.warn('[apple-webhook] monthly grant skipped — unknown tier', {
            originalTransactionId,
            tierLevel,
        });
        return;
    }
    const monthIndex = computeMonthIndex(sub.startsAt, at);
    await db_1.default.$transaction(async (tx) => {
        await (0, subscription_grant_service_1.grantTierRewards)(sub.userId, tierLevel, {
            reason: client_1.SubscriptionGrantReason.MONTHLY_RENEWAL,
            subscriptionId: sub.id,
            monthIndex,
        }, tx);
    });
}
// ---------- APPLE WEBHOOK ----------
const processAppleWebhook = async (body) => {
    try {
        // Notification payload — Apple Root CA chain + ES256 imza doğrulaması ile decode.
        const decodedPayload = await (0, apple_jws_verifier_1.verifyAndDecodeNotification)(body.signedPayload);
        const signedTransactionInfo = decodedPayload.data?.signedTransactionInfo;
        if (!signedTransactionInfo) {
            logger_1.default.warn('[apple-webhook] data.signedTransactionInfo yok', {
                notificationType: decodedPayload.notificationType,
            });
            return { success: false, reason: 'missing_signedTransactionInfo' };
        }
        const transactionInfo = await (0, apple_jws_verifier_1.verifyAndDecodeTransaction)(signedTransactionInfo);
        const originalTransactionId = transactionInfo.originalTransactionId;
        if (!originalTransactionId) {
            logger_1.default.warn('[apple-webhook] transactionInfo.originalTransactionId yok');
            return { success: false, reason: 'missing_originalTransactionId' };
        }
        const newExpiresAt = transactionInfo.expiresDate
            ? new Date(Number(transactionInfo.expiresDate))
            : new Date();
        switch (decodedPayload.notificationType) {
            // ---- Aktif / yenilenen abonelik ----
            case app_store_server_library_1.NotificationTypeV2.DID_RENEW:
            case app_store_server_library_1.NotificationTypeV2.SUBSCRIBED:
            case app_store_server_library_1.NotificationTypeV2.RENEWAL_EXTENDED:
                await updateSubscriptionStatus(originalTransactionId, client_1.SubscriptionStatus.ACTIVE, newExpiresAt);
                // DID_RENEW → tier monthly grant (MONTHLY_RENEWAL). İdempotent.
                // SUBSCRIBED / RENEWAL_EXTENDED de aynı yolu kullanır; FIRST_PURCHASE
                // ilk satın alımda purchaseSubscription tarafından çağrıldı, burası monthly tick.
                if (decodedPayload.notificationType === app_store_server_library_1.NotificationTypeV2.DID_RENEW) {
                    await applyMonthlyGrantForOriginalTx(originalTransactionId, newExpiresAt);
                }
                break;
            // ---- Auto-renew toggle ----
            case app_store_server_library_1.NotificationTypeV2.DID_CHANGE_RENEWAL_STATUS:
            case app_store_server_library_1.NotificationTypeV2.DID_CHANGE_RENEWAL_PREF: {
                const signedRenewalInfo = decodedPayload.data?.signedRenewalInfo;
                if (!signedRenewalInfo) {
                    logger_1.default.warn('[apple-webhook] renewal info yok', {
                        notificationType: decodedPayload.notificationType,
                    });
                    break;
                }
                const renewalInfo = await (0, apple_jws_verifier_1.verifyAndDecodeRenewalInfo)(signedRenewalInfo);
                const isAutoRenewOn = renewalInfo.autoRenewStatus === app_store_server_library_1.AutoRenewStatus.ON;
                await updateAutoRenewStatus(originalTransactionId, isAutoRenewOn);
                break;
            }
            // ---- Pasif duruma geçiş ----
            case app_store_server_library_1.NotificationTypeV2.EXPIRED:
            case app_store_server_library_1.NotificationTypeV2.DID_FAIL_TO_RENEW:
            case app_store_server_library_1.NotificationTypeV2.GRACE_PERIOD_EXPIRED:
                await updateSubscriptionStatus(originalTransactionId, client_1.SubscriptionStatus.EXPIRED, newExpiresAt);
                break;
            // ---- İptal / iade ----
            case app_store_server_library_1.NotificationTypeV2.REVOKE:
            case app_store_server_library_1.NotificationTypeV2.REFUND:
                await updateSubscriptionStatus(originalTransactionId, client_1.SubscriptionStatus.CANCELED, new Date());
                break;
            // ---- İade geri alındı → abonelik yeniden aktif ----
            case app_store_server_library_1.NotificationTypeV2.REFUND_REVERSED:
                await updateSubscriptionStatus(originalTransactionId, client_1.SubscriptionStatus.ACTIVE, newExpiresAt);
                logger_1.default.info('[apple-webhook] refund reversed — subscription reactivated', {
                    originalTransactionId,
                });
                break;
            // ---- State değişikliği yok, log yeterli ----
            case app_store_server_library_1.NotificationTypeV2.REFUND_DECLINED:
            case app_store_server_library_1.NotificationTypeV2.PRICE_INCREASE:
            case app_store_server_library_1.NotificationTypeV2.OFFER_REDEEMED:
            case app_store_server_library_1.NotificationTypeV2.ONE_TIME_CHARGE:
            case app_store_server_library_1.NotificationTypeV2.CONSUMPTION_REQUEST:
            case app_store_server_library_1.NotificationTypeV2.EXTERNAL_PURCHASE_TOKEN:
            case app_store_server_library_1.NotificationTypeV2.TEST:
                logger_1.default.info('[apple-webhook] notification received (no state change)', {
                    notificationType: decodedPayload.notificationType,
                    subtype: decodedPayload.subtype,
                    originalTransactionId,
                });
                break;
            default:
                logger_1.default.warn('[apple-webhook] unknown notificationType', {
                    notificationType: decodedPayload.notificationType,
                    subtype: decodedPayload.subtype,
                });
                break;
        }
        return { success: true };
    }
    catch (error) {
        if (error instanceof apple_jws_verifier_1.VerificationException) {
            // Signed payload Apple'ın beklediği cert chain / imzaya uymuyor.
            // State değişikliği yok, controller tarafı Apple'a 200 döner (retry olmasın, log yeterli).
            logger_1.default.error('[apple-webhook] signedPayload doğrulaması başarısız', {
                status: error.status,
                message: error.message,
            });
            return { success: false, reason: 'verification_failed', status: error.status };
        }
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'WebhookApple');
    }
};
exports.processAppleWebhook = processAppleWebhook;
const processGoogleWebhook = async (body) => {
    try {
        const dataBuffer = Buffer.from(body.message.data, 'base64');
        const dataJson = JSON.parse(dataBuffer.toString('utf-8'));
        const { subscriptionNotification } = dataJson;
        if (!subscriptionNotification)
            return;
        const { notificationType, purchaseToken, subscriptionId } = subscriptionNotification;
        const subDetails = await store_provider_1.default.getSubscriptionDetails(client_1.PaymentProvider.GOOGLE, purchaseToken, subscriptionId);
        if (!subDetails) {
            return;
        }
        const originalTransactionId = subDetails.orderId || purchaseToken;
        const newExpiresAt = new Date(subDetails.expiryTimeMillis);
        const isAutoRenewing = subDetails.autoRenewing;
        switch (notificationType) {
            case 2:
            case 4:
                await updateSubscriptionStatus(originalTransactionId, client_1.SubscriptionStatus.ACTIVE, newExpiresAt);
                await updateAutoRenewStatus(originalTransactionId, isAutoRenewing);
                break;
            case 3:
                await updateAutoRenewStatus(originalTransactionId, false);
                break;
            case 5:
            case 6:
                await updateSubscriptionStatus(originalTransactionId, client_1.SubscriptionStatus.PAST_DUE, newExpiresAt);
                await updateAutoRenewStatus(originalTransactionId, isAutoRenewing);
                break;
            case 12:
            case 13:
                await updateSubscriptionStatus(originalTransactionId, client_1.SubscriptionStatus.EXPIRED, newExpiresAt);
                await updateAutoRenewStatus(originalTransactionId, isAutoRenewing);
                break;
            default:
                break;
        }
        return { success: true };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'WebhookGoogle');
    }
};
exports.processGoogleWebhook = processGoogleWebhook;
/**
 * Webhook'lardan yeni abonelik oluşturur veya mevcut aboneliği günceller
 */
async function createOrUpdateSubscription(userId, storeProductId, originalTransactionId, status, expiresAt, platform, isAutoRenewing) {
    // Store product'tan subscription plan'ı bul
    const storeProduct = await db_1.default.storeProduct.findUnique({
        where: { id: storeProductId },
        include: {
            subscriptionPlans: true,
        },
    });
    if (!storeProduct || storeProduct.subscriptionPlans.length === 0) {
        logger_1.default.warn('subscription.createOrUpdate.noPlan', { storeProductId, userId });
        return null;
    }
    const subscriptionPlan = storeProduct.subscriptionPlans[0]; // İlk plan'ı kullan
    // Mevcut aboneliği kontrol et
    const existing = await db_1.default.userSubscription.findUnique({
        where: { originalTransactionId },
        include: {
            subscriptionPlan: true,
        },
    });
    if (existing) {
        // Mevcut aboneliği güncelle
        return await updateSubscriptionStatus(originalTransactionId, status, expiresAt);
    }
    // Yeni abonelik oluştur
    return await db_1.default.$transaction(async (tx) => {
        const subscription = await tx.userSubscription.create({
            data: {
                userId,
                subscriptionPlanId: subscriptionPlan.id,
                storeProductId,
                originalTransactionId,
                latestTransactionId: originalTransactionId,
                platform,
                status,
                startsAt: new Date(),
                expiresAt,
                isAutoRenewing,
            },
            include: {
                subscriptionPlan: true,
            },
        });
        // Rol ataması (sadece ACTIVE durumda)
        const roleToAssignId = subscriptionPlan.roleToAssignId;
        if (roleToAssignId && status === client_1.SubscriptionStatus.ACTIVE) {
            await tx.userRole.upsert({
                where: {
                    userId_roleId: {
                        userId,
                        roleId: roleToAssignId,
                    },
                },
                update: {},
                create: {
                    userId,
                    roleId: roleToAssignId,
                },
            });
            logger_1.default.info('subscription.role.assigned', {
                userId,
                roleId: roleToAssignId,
                reason: 'webhook_new_subscription',
            });
        }
        logger_1.default.info('subscription.created.fromWebhook', {
            subscriptionId: subscription.id,
            userId,
            originalTransactionId,
        });
        return subscription;
    });
}
async function updateSubscriptionStatus(originalTransactionId, status, expiresAt) {
    // Önce mevcut aboneliği bul
    const subscription = await db_1.default.userSubscription.findUnique({
        where: { originalTransactionId },
        include: {
            subscriptionPlan: true,
        },
    });
    // Eğer abonelik yoksa, Purchase'tan userId'yi bul ve yeni abonelik oluştur
    if (!subscription) {
        // Purchase'tan userId'yi bul
        const purchase = await db_1.default.purchase.findFirst({
            where: {
                originalTransactionId: originalTransactionId,
                type: 'ITEM', // Subscription bir ITEM olarak satın alınmış olabilir
            },
            include: {
                caravanItem: {
                    include: {
                        storeProduct: {
                            include: {
                                subscriptionPlans: true,
                            },
                        },
                    },
                },
            },
            orderBy: {
                createdAt: 'desc',
            },
        });
        if (!purchase || !purchase.caravanItem?.storeProduct) {
            logger_1.default.warn('subscription.update.noPurchase', { originalTransactionId });
            return null;
        }
        const storeProduct = purchase.caravanItem.storeProduct;
        if (storeProduct.subscriptionPlans.length === 0) {
            logger_1.default.warn('subscription.update.noPlan', { storeProductId: storeProduct.id });
            return null;
        }
        const subscriptionPlan = storeProduct.subscriptionPlans[0];
        const userId = purchase.userId;
        // Yeni abonelik oluştur
        return await db_1.default.$transaction(async (tx) => {
            const newSubscription = await tx.userSubscription.create({
                data: {
                    userId,
                    subscriptionPlanId: subscriptionPlan.id,
                    storeProductId: storeProduct.id,
                    originalTransactionId,
                    latestTransactionId: originalTransactionId,
                    platform: purchase.provider,
                    status,
                    startsAt: new Date(),
                    expiresAt,
                    isAutoRenewing: true,
                },
                include: {
                    subscriptionPlan: true,
                },
            });
            logger_1.default.info('subscription.created.fromWebhook', {
                subscriptionId: newSubscription.id,
                userId,
                originalTransactionId,
            });
            return newSubscription;
        });
    }
    // Aboneliği güncelle ve rol yönetimini yap
    const roleToAssignId = subscription.subscriptionPlan.roleToAssignId;
    const userId = subscription.userId;
    await db_1.default.$transaction(async (tx) => {
        // Status güncelle
        await tx.userSubscription.update({
            where: { id: subscription.id },
            data: {
                status,
                expiresAt,
                isAutoRenewing: subscription.isAutoRenewing,
            },
        });
        // Rol yönetimi
        if (roleToAssignId) {
            if (status === client_1.SubscriptionStatus.ACTIVE) {
                // Aktif abonelik - rolü ata
                await tx.userRole.upsert({
                    where: {
                        userId_roleId: {
                            userId,
                            roleId: roleToAssignId,
                        },
                    },
                    update: {},
                    create: {
                        userId,
                        roleId: roleToAssignId,
                    },
                });
                logger_1.default.info('subscription.role.assigned', {
                    userId,
                    roleId: roleToAssignId,
                    reason: 'webhook_active',
                });
            }
            else if (status === client_1.SubscriptionStatus.EXPIRED || status === client_1.SubscriptionStatus.CANCELED) {
                // Expired veya Canceled - rolü kaldır
                await tx.userRole.deleteMany({
                    where: {
                        userId,
                        roleId: roleToAssignId,
                    },
                });
                logger_1.default.info('subscription.role.removed', {
                    userId,
                    roleId: roleToAssignId,
                    reason: `webhook_${status.toLowerCase()}`,
                });
            }
            // PAST_DUE durumunda rol kalır (grace period)
        }
    });
}
async function updateAutoRenewStatus(originalTransactionId, isAutoRenewing) {
    await db_1.default.userSubscription.updateMany({
        where: { originalTransactionId },
        data: { isAutoRenewing },
    });
}
// ---------- USER SUBSCRIPTION QUERIES ----------
/**
 * Kullanıcının aktif aboneliğini getirir.
 * Aktif abonelik: status = ACTIVE ve (expiresAt null veya expiresAt > now)
 */
async function getUserActiveSubscription(userId) {
    try {
        const now = new Date();
        const subscription = await db_1.default.userSubscription.findFirst({
            where: {
                userId,
                status: client_1.SubscriptionStatus.ACTIVE,
                OR: [
                    { expiresAt: null }, // Lifetime subscription
                    { expiresAt: { gt: now } }, // Not expired yet
                ],
            },
            include: {
                subscriptionPlan: {
                    include: {
                        roleToAssign: true,
                    },
                },
            },
            orderBy: {
                createdAt: 'desc', // En yeni aboneliği getir
            },
        });
        return subscription;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'UserSubscription');
    }
}
/**
 * Kullanıcının aktif aboneliği var mı kontrol eder.
 */
async function hasActiveSubscription(userId) {
    const subscription = await getUserActiveSubscription(userId);
    return subscription !== null;
}
/**
 * Kullanıcının tüm aboneliklerini getirir.
 */
async function getUserSubscriptions(userId) {
    try {
        const subscriptions = await db_1.default.userSubscription.findMany({
            where: { userId },
            include: {
                subscriptionPlan: {
                    include: {
                        roleToAssign: true,
                    },
                },
            },
            orderBy: {
                createdAt: 'desc',
            },
        });
        return subscriptions;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'UserSubscription');
    }
}
//# sourceMappingURL=subscription.service.js.map