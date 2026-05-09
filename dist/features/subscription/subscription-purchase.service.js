"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.purchaseSubscription = void 0;
const db_1 = __importDefault(require("../../core/config/db"));
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const logger_1 = __importDefault(require("../../core/config/logger"));
const store_provider_1 = __importDefault(require("../store-provider"));
const client_1 = require("@prisma/client");
const context_1 = require("../../core/config/context");
const permission_service_1 = require("../../core/services/permission.service");
const subscription_grant_service_1 = require("./grant/subscription-grant.service");
/**
 * Kullanıcı abonelik satın alır (İlk satın alma)
 * Bu endpoint frontend'den çağrılır, satın alma doğrulanır ve UserSubscription oluşturulur
 * Sonrasında webhook'lar aboneliği yönetir (yenileme, iptal, vs.)
 */
const purchaseSubscription = async (data) => {
    try {
        (0, permission_service_1.ensurePermission)('subscription/PURCHASE', { allowRoles: ['USER'] });
        const ctx = (0, context_1.getSecureContext)();
        if (!ctx) {
            throw new error_1.HttpError(401, 'Unauthorized');
        }
        const userId = ctx.userId;
        const { storeProductId, receipt, provider } = data;
        logger_1.default.debug('subscription.purchase.start', { userId, storeProductId, provider });
        // StoreProduct'ı kontrol et (ID veya Apple/Google product ID ile arama)
        let storeProduct = await db_1.default.storeProduct.findUnique({
            where: { id: storeProductId },
            include: {
                subscriptionPlans: true,
            },
        });
        // UUID ile bulunamadıysa Apple/Google product ID ile dene
        if (!storeProduct) {
            storeProduct = await db_1.default.storeProduct.findFirst({
                where: {
                    OR: [
                        { appleProductId: storeProductId },
                        { googleProductId: storeProductId },
                    ],
                },
                include: {
                    subscriptionPlans: true,
                },
            });
        }
        if (!storeProduct) {
            throw new error_1.HttpError(404, 'Store product not found');
        }
        if (storeProduct.subscriptionPlans.length === 0) {
            throw new error_1.HttpError(400, 'Store product has no subscription plan');
        }
        const subscriptionPlan = storeProduct.subscriptionPlans[0];
        const providerProductId = provider === client_1.PaymentProvider.APPLE
            ? storeProduct.appleProductId
            : storeProduct.googleProductId;
        // Satın alma doğrulama
        const validationResult = await store_provider_1.default.validate({
            provider,
            token: receipt,
            productId: providerProductId,
        });
        if (!validationResult.success || !validationResult.isValid) {
            throw new error_1.HttpError(400, 'Subscription purchase validation failed', {
                provider,
                validationError: validationResult.error,
                transactionId: validationResult.transactionId,
            }, 'SUBSCRIPTION_PURCHASE_VALIDATION_ERROR');
        }
        const originalTransactionId = validationResult.originalTransactionId || validationResult.transactionId;
        // Abonelik detaylarını al (expiry date için)
        let expiresAt = null;
        if (subscriptionPlan.duration === 'MONTHLY') {
            expiresAt = new Date();
            expiresAt.setMonth(expiresAt.getMonth() + 1);
        }
        // UserSubscription oluştur
        const subscription = await db_1.default.$transaction(async (tx) => {
            // Mevcut abonelik var mı kontrol et
            const existing = await tx.userSubscription.findUnique({
                where: { originalTransactionId },
            });
            if (existing) {
                logger_1.default.warn('subscription.purchase.alreadyExists', { originalTransactionId, userId });
                throw new error_1.HttpError(409, 'Subscription already exists');
            }
            // Yeni abonelik oluştur
            const newSubscription = await tx.userSubscription.create({
                data: {
                    userId,
                    subscriptionPlanId: subscriptionPlan.id,
                    storeProductId,
                    originalTransactionId,
                    latestTransactionId: validationResult.transactionId,
                    platform: provider,
                    status: client_1.SubscriptionStatus.ACTIVE,
                    startsAt: new Date(),
                    expiresAt,
                    isAutoRenewing: true,
                },
                include: {
                    subscriptionPlan: true,
                },
            });
            // Kullanıcıya abonelik rolünü ata
            const roleToAssignId = subscriptionPlan.roleToAssignId;
            if (roleToAssignId) {
                await tx.userRole.upsert({
                    where: {
                        userId_roleId: {
                            userId,
                            roleId: roleToAssignId,
                        },
                    },
                    update: {}, // Zaten varsa güncelleme yapma
                    create: {
                        userId,
                        roleId: roleToAssignId,
                    },
                });
                logger_1.default.info('subscription.role.assigned', {
                    userId,
                    roleId: roleToAssignId,
                    subscriptionId: newSubscription.id,
                });
            }
            logger_1.default.info('subscription.purchase.success', {
                subscriptionId: newSubscription.id,
                userId,
                originalTransactionId,
            });
            // Tier grant — first-purchase content (plan §10.5).
            // İçerik `TIER_GRANTS[tierLevel].firstGrant` config'inden gelir.
            // Idempotency: (subscriptionId, FIRST_PURCHASE, monthIndex=0) unique.
            const tierLevel = subscriptionPlan.tierLevel;
            if (tierLevel >= 1 && tierLevel <= 4) {
                await (0, subscription_grant_service_1.grantTierRewards)(userId, tierLevel, {
                    reason: client_1.SubscriptionGrantReason.FIRST_PURCHASE,
                    subscriptionId: newSubscription.id,
                    monthIndex: 0,
                }, tx);
            }
            else {
                logger_1.default.warn('subscription.purchase.unknownTierLevel', {
                    subscriptionId: newSubscription.id,
                    tierLevel,
                });
            }
            return newSubscription;
        });
        return subscription;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'SubscriptionPurchase');
    }
};
exports.purchaseSubscription = purchaseSubscription;
//# sourceMappingURL=subscription-purchase.service.js.map