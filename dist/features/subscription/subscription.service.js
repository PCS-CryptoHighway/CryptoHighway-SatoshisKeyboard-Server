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
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const db_1 = __importDefault(require("../../core/config/db"));
const store_provider_1 = __importDefault(require("../store-provider"));
const logger_1 = __importDefault(require("../../core/config/logger"));
function parseAppleJwt(token) {
    const parts = token.split('.');
    if (parts.length < 2)
        throw new Error('Invalid JWT');
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = Buffer.from(base64, 'base64').toString('utf8');
    return JSON.parse(jsonPayload);
}
// ---------- APPLE WEBHOOK ----------
const processAppleWebhook = async (body) => {
    try {
        const decodedPayload = parseAppleJwt(body.signedPayload);
        const transactionInfo = parseAppleJwt(decodedPayload.data.signedTransactionInfo);
        const { originalTransactionId, expiresDate } = transactionInfo;
        const newExpiresAt = expiresDate ? new Date(Number(expiresDate)) : new Date();
        switch (decodedPayload.notificationType) {
            case 'DID_RENEW':
            case 'SUBSCRIBED':
                await updateSubscriptionStatus(originalTransactionId, client_1.SubscriptionStatus.ACTIVE, newExpiresAt);
                break;
            case 'DID_CHANGE_RENEWAL_STATUS': {
                const renewalInfo = parseAppleJwt(decodedPayload.data.signedRenewalInfo);
                const isAutoRenewOn = renewalInfo.autoRenewStatus === 1;
                await updateAutoRenewStatus(originalTransactionId, isAutoRenewOn);
                break;
            }
            case 'EXPIRED':
            case 'DID_FAIL_TO_RENEW':
                await updateSubscriptionStatus(originalTransactionId, client_1.SubscriptionStatus.EXPIRED, newExpiresAt);
                break;
            case 'REVOKE':
                await updateSubscriptionStatus(originalTransactionId, client_1.SubscriptionStatus.CANCELED, new Date());
                break;
        }
        return { success: true };
    }
    catch (error) {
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