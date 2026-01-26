"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateUserSubscriptionCommandSchema = exports.updateUserSubscriptionRequestSchema = exports.createUserSubscriptionCommandSchema = exports.createUserSubscriptionRequestSchema = void 0;
const zod_1 = require("zod");
const client_1 = require("@prisma/client");
exports.createUserSubscriptionRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        userId: zod_1.z.string().min(1, 'User ID is required'),
        subscriptionPlanId: zod_1.z.string().min(1, 'Subscription plan ID is required'),
        storeProductId: zod_1.z.string().optional(),
        originalTransactionId: zod_1.z.string().optional(),
        latestTransactionId: zod_1.z.string().optional(),
        platform: zod_1.z.nativeEnum(client_1.PaymentProvider).optional(),
        startsAt: zod_1.z.string().datetime().optional(),
        expiresAt: zod_1.z.string().datetime().optional(),
        isAutoRenewing: zod_1.z.boolean().optional(),
    }),
});
exports.createUserSubscriptionCommandSchema = zod_1.z.object({
    userId: zod_1.z.string().min(1, 'User ID is required'),
    subscriptionPlanId: zod_1.z.string().min(1, 'Subscription plan ID is required'),
    storeProductId: zod_1.z.string().optional(),
    originalTransactionId: zod_1.z.string().optional(),
    latestTransactionId: zod_1.z.string().optional(),
    platform: zod_1.z.nativeEnum(client_1.PaymentProvider).optional(),
    startsAt: zod_1.z.date().optional(),
    expiresAt: zod_1.z.date().optional(),
    isAutoRenewing: zod_1.z.boolean().optional(),
});
exports.updateUserSubscriptionRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        status: zod_1.z.nativeEnum(client_1.SubscriptionStatus).optional(),
        expiresAt: zod_1.z.string().datetime().optional(),
        isAutoRenewing: zod_1.z.boolean().optional(),
        cancelledAt: zod_1.z.string().datetime().optional(),
    }),
    params: zod_1.z.object({
        id: zod_1.z.string().min(1, 'Subscription ID is required'),
    }),
});
exports.updateUserSubscriptionCommandSchema = zod_1.z.object({
    id: zod_1.z.string().min(1, 'Subscription ID is required'),
    status: zod_1.z.nativeEnum(client_1.SubscriptionStatus).optional(),
    expiresAt: zod_1.z.date().optional(),
    isAutoRenewing: zod_1.z.boolean().optional(),
    cancelledAt: zod_1.z.date().optional(),
});
//# sourceMappingURL=user-subscription.schema.js.map