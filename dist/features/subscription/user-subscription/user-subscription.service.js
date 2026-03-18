"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.cancelUserSubscription = exports.updateUserSubscription = exports.createUserSubscription = exports.listUserSubscriptions = void 0;
const db_1 = __importDefault(require("../../../core/config/db"));
const error_1 = require("../../../core/types/error");
const problems_1 = require("../../../utils/problems");
const validate_1 = require("../../../utils/validate");
const client_1 = require("@prisma/client");
const logger_1 = __importDefault(require("../../../core/config/logger"));
const user_subscription_schema_1 = require("./user-subscription.schema");
/**
 * Tüm kullanıcı aboneliklerini listeler (Admin)
 */
const listUserSubscriptions = async (search) => {
    try {
        logger_1.default.debug('userSubscription.list.start', { search });
        const where = search
            ? {
                user: {
                    OR: [
                        { username: { contains: search, mode: 'insensitive' } },
                        { email: { contains: search, mode: 'insensitive' } },
                    ],
                },
            }
            : undefined;
        const subscriptions = await db_1.default.userSubscription.findMany({
            where,
            include: {
                subscriptionPlan: true,
                user: {
                    select: {
                        id: true,
                        username: true,
                        email: true,
                    },
                },
            },
            orderBy: { createdAt: 'desc' },
        });
        logger_1.default.info('userSubscription.list.success', { count: subscriptions.length });
        return subscriptions;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'UserSubscription');
    }
};
exports.listUserSubscriptions = listUserSubscriptions;
/**
 * Kullanıcıyı abone eder (manuel olarak)
 */
const createUserSubscription = async (data) => {
    try {
        const cmd = (0, validate_1.validate)(user_subscription_schema_1.createUserSubscriptionCommandSchema, data);
        logger_1.default.debug('userSubscription.create.start', { data: cmd });
        const subscription = await db_1.default.$transaction(async (tx) => {
            // Subscription plan'ı kontrol et
            const plan = await tx.subscriptionPlan.findUnique({
                where: { id: cmd.subscriptionPlanId },
            });
            if (!plan) {
                throw new error_1.HttpError(404, 'Subscription plan not found');
            }
            // Kullanıcıyı kontrol et
            const user = await tx.user.findUnique({
                where: { id: cmd.userId },
            });
            if (!user) {
                throw new error_1.HttpError(404, 'User not found');
            }
            // Abonelik oluştur
            const subscription = await tx.userSubscription.create({
                data: {
                    userId: cmd.userId,
                    subscriptionPlanId: cmd.subscriptionPlanId,
                    storeProductId: cmd.storeProductId,
                    originalTransactionId: cmd.originalTransactionId || `manual-${Date.now()}`,
                    latestTransactionId: cmd.latestTransactionId,
                    platform: cmd.platform || client_1.PaymentProvider.APPLE, // Default
                    status: client_1.SubscriptionStatus.ACTIVE,
                    startsAt: cmd.startsAt || new Date(),
                    expiresAt: cmd.expiresAt,
                    isAutoRenewing: cmd.isAutoRenewing ?? false,
                },
                include: {
                    subscriptionPlan: true,
                },
            });
            logger_1.default.info('userSubscription.create.success', {
                subscriptionId: subscription.id,
                userId: cmd.userId,
                planId: cmd.subscriptionPlanId,
            });
            return subscription;
        });
        return subscription;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'UserSubscription');
    }
};
exports.createUserSubscription = createUserSubscription;
/**
 * Kullanıcı aboneliğini günceller
 */
const updateUserSubscription = async (data) => {
    try {
        const cmd = (0, validate_1.validate)(user_subscription_schema_1.updateUserSubscriptionCommandSchema, data);
        logger_1.default.debug('userSubscription.update.start', { data: cmd });
        const subscription = await db_1.default.userSubscription.update({
            where: { id: cmd.id },
            data: {
                status: cmd.status,
                expiresAt: cmd.expiresAt,
                isAutoRenewing: cmd.isAutoRenewing,
                cancelledAt: cmd.cancelledAt,
            },
            include: {
                subscriptionPlan: {
                    include: {},
                },
            },
        });
        logger_1.default.info('userSubscription.update.success', { subscriptionId: cmd.id });
        return subscription;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'UserSubscription');
    }
};
exports.updateUserSubscription = updateUserSubscription;
/**
 * Kullanıcı aboneliğini iptal eder
 */
const cancelUserSubscription = async (subscriptionId) => {
    try {
        logger_1.default.debug('userSubscription.cancel.start', { subscriptionId });
        const subscription = await db_1.default.$transaction(async (tx) => {
            const sub = await tx.userSubscription.findUnique({
                where: { id: subscriptionId },
                include: {
                    subscriptionPlan: true,
                },
            });
            if (!sub) {
                throw new error_1.HttpError(404, 'Subscription not found');
            }
            // Aboneliği iptal et
            const updated = await tx.userSubscription.update({
                where: { id: subscriptionId },
                data: {
                    status: client_1.SubscriptionStatus.CANCELED,
                    cancelledAt: new Date(),
                    isAutoRenewing: false,
                },
            });
            logger_1.default.info('userSubscription.cancel.success', { subscriptionId });
            return updated;
        });
        return subscription;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'UserSubscription');
    }
};
exports.cancelUserSubscription = cancelUserSubscription;
//# sourceMappingURL=user-subscription.service.js.map