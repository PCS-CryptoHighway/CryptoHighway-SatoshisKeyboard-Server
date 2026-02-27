"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendPushNotificationBatch = void 0;
const logger_1 = __importDefault(require("../config/logger"));
const firebase_1 = __importDefault(require("../../core/config/firebase"));
// TODO: Implement real Firebase Admin SDK sendEach method
const sendPushNotificationBatch = async (messages) => {
    if (messages.length === 0) {
        return [];
    }
    // 🛡️ DEV modunda gerçek bildirim gönderme
    if (process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test') {
        logger_1.default.warn(`[FirebasePushService] DEV MODE - Skipping ${messages.length} push notifications (not sent to real users)`);
        return messages.map(() => ({
            success: true,
            messageId: 'DEV_MODE_MOCK',
        }));
    }
    const fcmMessages = messages.map(msg => ({
        token: msg.token,
        notification: {
            title: msg.title,
            body: msg.body,
        },
        data: msg.data || {},
    }));
    try {
        logger_1.default.info(`[FirebasePushService] Sending ${messages.length} messages via FCM...`);
        const batchResponse = await firebase_1.default.messaging().sendEach(fcmMessages);
        const results = batchResponse.responses.map((resp) => {
            if (resp.success) {
                return {
                    success: true,
                    messageId: resp.messageId,
                };
            }
            else {
                return {
                    success: false,
                    error: {
                        code: resp.error?.code || 'unknown-error',
                        message: resp.error?.message || 'Unknown FCM error',
                    },
                };
            }
        });
        logger_1.default.info(`[FirebasePushService] Batch complete. Success: ${batchResponse.successCount}, Failure: ${batchResponse.failureCount}`);
        return results;
    }
    catch (error) {
        logger_1.default.error('[FirebasePushService] Critical error sending batch', { error });
        return messages.map(() => ({
            success: false,
            error: {
                code: 'batch-network-error',
                message: 'Entire batch failed due to an exception',
            },
        }));
    }
};
exports.sendPushNotificationBatch = sendPushNotificationBatch;
//# sourceMappingURL=push.service.js.map