"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendPushNotificationBatch = void 0;
const logger_1 = __importDefault(require("../config/logger"));
// TODO: Implement real Firebase Admin SDK sendEach method
const sendPushNotificationBatch = async (messages) => {
    logger_1.default.info(`[FirebasePushService] Simulating sending ${messages.length} messages...`);
    const results = messages.map(msg => {
        if (msg.token === 'INVALID_TOKEN_FOR_TESTING') {
            return {
                success: false,
                error: {
                    code: 'messaging/registration-token-not-registered',
                    message: 'The provided registration token is not registered.',
                },
            };
        }
        return {
            success: true,
            messageId: `fake-fcm-id-${Math.random().toString(36).substring(2, 10)}`,
        };
    });
    await new Promise(resolve => setTimeout(resolve, 250));
    logger_1.default.info(`[FirebasePushService] Simulation complete.`);
    return results;
};
exports.sendPushNotificationBatch = sendPushNotificationBatch;
//# sourceMappingURL=push.service.js.map