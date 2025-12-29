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
exports.handleGoogleWebhook = exports.getRefund = exports.listRefunds = exports.processRefund = void 0;
const refundService = __importStar(require("./refund.service"));
const validate_1 = require("../../utils/validate");
const refund_schema_1 = require("./refund.schema");
const logger_1 = __importDefault(require("../../core/config/logger"));
/**
 * Manuel refund işlemi (Admin only)
 */
const processRefund = async (req, res, next) => {
    try {
        const command = (0, validate_1.validate)(refund_schema_1.processRefundCommandSchema, req.body);
        const result = await refundService.processRefund(command);
        res.status(200).json({
            success: true,
            data: result,
        });
    }
    catch (error) {
        next(error);
    }
};
exports.processRefund = processRefund;
/**
 * Refund listesi (Admin only)
 */
const listRefunds = async (req, res, next) => {
    try {
        const query = (0, validate_1.validate)(refund_schema_1.listRefundsQuerySchema, req.query);
        const refunds = await refundService.listRefunds(query);
        res.status(200).json({
            success: true,
            data: refunds,
        });
    }
    catch (error) {
        next(error);
    }
};
exports.listRefunds = listRefunds;
/**
 * Tekil refund getir (Admin only)
 */
const getRefund = async (req, res, next) => {
    try {
        const { id } = req.params;
        const refund = await refundService.getRefund(id);
        res.status(200).json({
            success: true,
            data: refund,
        });
    }
    catch (error) {
        next(error);
    }
};
exports.getRefund = getRefund;
/**
 * Google Play RTDN Webhook Handler
 *
 * Bu endpoint Cloud Pub/Sub push subscription tarafından çağrılır.
 * Pub/Sub mesajları base64 encoded gelir.
 */
const handleGoogleWebhook = async (req, res, next) => {
    try {
        // Pub/Sub message format
        const message = req.body?.message;
        if (!message?.data) {
            logger_1.default.warn('refund.webhook.no_data', { body: req.body });
            return res.status(200).send('OK - No data'); // Pub/Sub'a 200 dön, retry'ı önle
        }
        // Decode base64 message
        const decodedData = Buffer.from(message.data, 'base64').toString('utf-8');
        const notification = JSON.parse(decodedData);
        logger_1.default.info('refund.webhook.received', {
            notification,
            messageId: message.messageId,
            publishTime: message.publishTime,
        });
        // Handle different notification types
        if (notification.oneTimeProductNotification) {
            const { purchaseToken, sku, notificationType } = notification.oneTimeProductNotification;
            // Type 2 = ONE_TIME_PRODUCT_CANCELED (Voided purchase)
            if (notificationType === 2) {
                logger_1.default.info('refund.webhook.voided_purchase', { purchaseToken, sku, notificationType });
                const orderId = notification.orderId || '';
                await refundService.processGoogleRefund(purchaseToken, sku, orderId, notificationType);
            }
        }
        if (notification.subscriptionNotification) {
            const { purchaseToken, subscriptionId, notificationType } = notification.subscriptionNotification;
            // Type 12 = SUBSCRIPTION_REVOKED (Refund)
            if (notificationType === 12) {
                logger_1.default.info('refund.webhook.subscription_revoked', {
                    purchaseToken,
                    subscriptionId,
                    notificationType,
                });
                const orderId = notification.orderId || '';
                await refundService.processGoogleRefund(purchaseToken, subscriptionId, orderId, notificationType);
            }
        }
        // Voided purchases notification (alternative format)
        if (notification.voidedPurchaseNotification) {
            const { purchaseToken, orderId, productType, refundType } = notification.voidedPurchaseNotification;
            logger_1.default.info('refund.webhook.voided_notification', {
                purchaseToken,
                orderId,
                productType,
                refundType,
            });
            await refundService.processGoogleRefund(purchaseToken, '', // productId not available in this format
            orderId, 0);
        }
        // Always return 200 to acknowledge receipt
        res.status(200).send('OK');
    }
    catch (error) {
        // Log error but still return 200 to prevent Pub/Sub retries
        logger_1.default.error('refund.webhook.error', { error, body: req.body });
        res.status(200).send('OK - Error logged');
    }
};
exports.handleGoogleWebhook = handleGoogleWebhook;
//# sourceMappingURL=refund.controller.js.map