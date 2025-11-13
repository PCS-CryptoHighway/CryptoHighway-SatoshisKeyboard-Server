"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendNotificationEvent = exports.notificationQueue = exports.NOTIFICATION_QUEUE_NAME = void 0;
const bullmq_1 = require("bullmq");
const bullmq_2 = require("../../core/config/bullmq");
const logger_1 = __importDefault(require("../../core/config/logger"));
exports.NOTIFICATION_QUEUE_NAME = 'notification-event-queue';
exports.notificationQueue = new bullmq_1.Queue(exports.NOTIFICATION_QUEUE_NAME, {
    connection: bullmq_2.bullmqConnection,
    defaultJobOptions: {
        attempts: 5,
        backoff: {
            type: 'exponential',
            delay: 1000,
        },
        removeOnComplete: true,
        removeOnFail: 1000,
    },
});
const sendNotificationEvent = async (payload) => {
    logger_1.default.info('sendNotificationEvent', { payload });
    return exports.notificationQueue.add('send-notification', payload);
};
exports.sendNotificationEvent = sendNotificationEvent;
//# sourceMappingURL=notification.queue.js.map