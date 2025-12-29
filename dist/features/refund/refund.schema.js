"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VOIDED_PURCHASE_TYPE = exports.GOOGLE_NOTIFICATION_TYPES = exports.listRefundsQuerySchema = exports.processRefundCommandSchema = void 0;
const zod_1 = require("zod");
const client_1 = require("@prisma/client");
exports.processRefundCommandSchema = zod_1.z.object({
    purchaseId: zod_1.z.string().uuid(),
    reason: zod_1.z.nativeEnum(client_1.RefundReason),
    googleOrderId: zod_1.z.string().optional(),
    notificationType: zod_1.z.number().int().optional(),
});
exports.listRefundsQuerySchema = zod_1.z.object({
    take: zod_1.z.coerce.number().int().min(1).max(100).optional(),
    cursor: zod_1.z.string().uuid().optional(),
});
// Google Play RTDN Notification Types for Voided Purchases
exports.GOOGLE_NOTIFICATION_TYPES = {
    SUBSCRIPTION_RECOVERED: 1,
    SUBSCRIPTION_RENEWED: 2,
    SUBSCRIPTION_CANCELED: 3,
    SUBSCRIPTION_PURCHASED: 4,
    SUBSCRIPTION_ON_HOLD: 5,
    SUBSCRIPTION_IN_GRACE_PERIOD: 6,
    SUBSCRIPTION_RESTARTED: 7,
    SUBSCRIPTION_PRICE_CHANGE_CONFIRMED: 8,
    SUBSCRIPTION_DEFERRED: 9,
    SUBSCRIPTION_PAUSED: 10,
    SUBSCRIPTION_PAUSE_SCHEDULE_CHANGED: 11,
    SUBSCRIPTION_REVOKED: 12,
    SUBSCRIPTION_EXPIRED: 13,
    // One-time products
    ONE_TIME_PRODUCT_PURCHASED: 1,
    ONE_TIME_PRODUCT_CANCELED: 2,
};
// Voided purchase notification type
exports.VOIDED_PURCHASE_TYPE = 2; // For oneTimeProductNotification
//# sourceMappingURL=refund.schema.js.map