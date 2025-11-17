"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.processGoogleWebhook = exports.processAppleWebhook = void 0;
const client_1 = require("@prisma/client");
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const db_1 = __importDefault(require("../../core/config/db"));
const role_service_1 = require("../role/role.service");
const store_provider_1 = __importDefault(require("../store-provider"));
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
                await updateSubscriptionStatus(originalTransactionId, client_1.SubscriptionStatus.ACTIVE, newExpiresAt, true);
                break;
            case 'DID_CHANGE_RENEWAL_STATUS': {
                const renewalInfo = parseAppleJwt(decodedPayload.data.signedRenewalInfo);
                const isAutoRenewOn = renewalInfo.autoRenewStatus === 1;
                await updateAutoRenewStatus(originalTransactionId, isAutoRenewOn);
                break;
            }
            case 'EXPIRED':
            case 'DID_FAIL_TO_RENEW':
                await updateSubscriptionStatus(originalTransactionId, client_1.SubscriptionStatus.EXPIRED, newExpiresAt, false);
                break;
            case 'REVOKE':
                await updateSubscriptionStatus(originalTransactionId, client_1.SubscriptionStatus.CANCELED, new Date(), false);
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
                await updateSubscriptionStatus(originalTransactionId, client_1.SubscriptionStatus.ACTIVE, newExpiresAt, true);
                await updateAutoRenewStatus(originalTransactionId, isAutoRenewing);
                break;
            case 3:
                await updateAutoRenewStatus(originalTransactionId, false);
                break;
            case 5:
            case 6:
                await updateSubscriptionStatus(originalTransactionId, client_1.SubscriptionStatus.PAST_DUE, newExpiresAt, false);
                await updateAutoRenewStatus(originalTransactionId, isAutoRenewing);
                break;
            case 12:
            case 13:
                await updateSubscriptionStatus(originalTransactionId, client_1.SubscriptionStatus.EXPIRED, newExpiresAt, false);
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
async function updateSubscriptionStatus(originalTransactionId, status, expiresAt, grantRole) {
    const subscription = await db_1.default.userSubscription.findUnique({
        where: { originalTransactionId },
        include: {
            subscriptionPlan: {
                include: {
                    roleToAssign: true,
                },
            },
        },
    });
    if (!subscription)
        return;
    if (!subscription.subscriptionPlan.roleToAssign) {
        await db_1.default.userSubscription.update({
            where: { id: subscription.id },
            data: {
                status,
                expiresAt,
            },
        });
        return;
    }
    await db_1.default.$transaction(async (tx) => {
        await tx.userSubscription.update({
            where: { id: subscription.id },
            data: {
                status,
                expiresAt,
                isAutoRenewing: subscription.isAutoRenewing,
            },
        });
        const roleName = subscription.subscriptionPlan.roleToAssign.name;
        const userId = subscription.userId;
        if (grantRole) {
            await (0, role_service_1.assignRole)({
                userId,
                roleName,
                assignedBy: 'SYSTEM',
            }, tx);
        }
        else {
            await (0, role_service_1.removeRole)({
                userId,
                roleName,
            }, tx);
        }
    });
}
async function updateAutoRenewStatus(originalTransactionId, isAutoRenewing) {
    await db_1.default.userSubscription.updateMany({
        where: { originalTransactionId },
        data: { isAutoRenewing },
    });
}
//# sourceMappingURL=subscription.service.js.map