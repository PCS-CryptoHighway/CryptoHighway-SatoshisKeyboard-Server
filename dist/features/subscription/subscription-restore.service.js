"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.restoreSubscription = void 0;
const db_1 = __importDefault(require("../../core/config/db"));
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const logger_1 = __importDefault(require("../../core/config/logger"));
const store_provider_1 = __importDefault(require("../store-provider"));
const client_1 = require("@prisma/client");
const context_1 = require("../../core/config/context");
const permission_service_1 = require("../../core/services/permission.service");
/**
 * Restore subscription from Google Play
 * Called when user reinstalls app or changes device
 * Validates purchase with Google Play API and creates/updates UserSubscription
 */
const restoreSubscription = async (data) => {
    try {
        (0, permission_service_1.ensurePermission)('subscription/PURCHASE', { allowRoles: ['USER'] });
        const ctx = (0, context_1.getSecureContext)();
        if (!ctx) {
            throw new error_1.HttpError(401, 'Unauthorized');
        }
        const userId = ctx.userId;
        const { purchaseToken, productId } = data;
        logger_1.default.debug('subscription.restore.start', { userId, productId });
        // Find StoreProduct by googleProductId
        const storeProduct = await db_1.default.storeProduct.findFirst({
            where: { googleProductId: productId },
            include: {
                subscriptionPlans: true,
            },
        });
        if (!storeProduct) {
            throw new error_1.HttpError(404, 'Store product not found for this product ID');
        }
        if (storeProduct.subscriptionPlans.length === 0) {
            throw new error_1.HttpError(400, 'Store product has no subscription plan');
        }
        const subscriptionPlan = storeProduct.subscriptionPlans[0];
        // Validate purchase with Google Play API
        const validationResult = await store_provider_1.default.validate({
            provider: client_1.PaymentProvider.GOOGLE,
            token: purchaseToken,
            productId: productId,
        });
        if (!validationResult.success || !validationResult.isValid) {
            throw new error_1.HttpError(400, 'Subscription restore validation failed', {
                validationError: validationResult.error,
                transactionId: validationResult.transactionId,
            }, 'SUBSCRIPTION_RESTORE_VALIDATION_ERROR');
        }
        const originalTransactionId = validationResult.originalTransactionId || validationResult.transactionId;
        // Get subscription details from Google Play for expiry date
        const subDetails = await store_provider_1.default.getSubscriptionDetails(client_1.PaymentProvider.GOOGLE, purchaseToken, productId);
        let expiresAt = null;
        let isAutoRenewing = true;
        if (subDetails) {
            expiresAt = new Date(subDetails.expiryTimeMillis);
            isAutoRenewing = subDetails.autoRenewing;
        }
        else {
            // Fallback: calculate expiry based on plan duration
            if (subscriptionPlan.duration === 'MONTHLY') {
                expiresAt = new Date();
                expiresAt.setMonth(expiresAt.getMonth() + 1);
            }
        }
        // Check if user already has this subscription
        const existingSubscription = await db_1.default.userSubscription.findUnique({
            where: { originalTransactionId },
            include: {
                subscriptionPlan: true,
            },
        });
        if (existingSubscription) {
            // Update existing subscription
            const updatedSubscription = await db_1.default.$transaction(async (tx) => {
                const updated = await tx.userSubscription.update({
                    where: { id: existingSubscription.id },
                    data: {
                        status: client_1.SubscriptionStatus.ACTIVE,
                        expiresAt,
                        isAutoRenewing,
                        latestTransactionId: validationResult.transactionId,
                    },
                    include: {
                        subscriptionPlan: true,
                    },
                });
                // Ensure role is assigned
                const roleToAssignId = existingSubscription.subscriptionPlan.roleToAssignId;
                if (roleToAssignId) {
                    await tx.userRole.upsert({
                        where: {
                            userId_roleId: {
                                userId: existingSubscription.userId,
                                roleId: roleToAssignId,
                            },
                        },
                        update: {},
                        create: {
                            userId: existingSubscription.userId,
                            roleId: roleToAssignId,
                        },
                    });
                }
                logger_1.default.info('subscription.restore.updated', {
                    subscriptionId: updated.id,
                    userId: existingSubscription.userId,
                    originalTransactionId,
                });
                return updated;
            });
            return updatedSubscription;
        }
        // Create new subscription
        const subscription = await db_1.default.$transaction(async (tx) => {
            const newSubscription = await tx.userSubscription.create({
                data: {
                    userId,
                    subscriptionPlanId: subscriptionPlan.id,
                    storeProductId: storeProduct.id,
                    originalTransactionId,
                    latestTransactionId: validationResult.transactionId,
                    platform: client_1.PaymentProvider.GOOGLE,
                    status: client_1.SubscriptionStatus.ACTIVE,
                    startsAt: new Date(),
                    expiresAt,
                    isAutoRenewing,
                },
                include: {
                    subscriptionPlan: true,
                },
            });
            // Assign role
            const roleToAssignId = subscriptionPlan.roleToAssignId;
            if (roleToAssignId) {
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
                    subscriptionId: newSubscription.id,
                });
            }
            logger_1.default.info('subscription.restore.created', {
                subscriptionId: newSubscription.id,
                userId,
                originalTransactionId,
            });
            return newSubscription;
        });
        return subscription;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'SubscriptionRestore');
    }
};
exports.restoreSubscription = restoreSubscription;
//# sourceMappingURL=subscription-restore.service.js.map