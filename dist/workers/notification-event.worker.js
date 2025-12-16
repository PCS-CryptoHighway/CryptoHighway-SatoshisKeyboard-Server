"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationEventWorker = exports.NOTIFICATION_CHANNEL = void 0;
const bullmq_1 = require("bullmq");
const bullmq_2 = require("../core/config/bullmq");
const logger_1 = __importDefault(require("../core/config/logger"));
const notification_service_1 = require("../features/notification/notification.service");
const notification_queue_1 = require("../features/notification/notification.queue");
const redis_1 = require("../core/config/redis");
exports.NOTIFICATION_CHANNEL = 'notifications:new';
class NotificationEventWorker {
    worker = null;
    async start() {
        if (this.worker)
            return;
        logger_1.default.info('[NotificationEventWorker] starting...');
        this.worker = new bullmq_1.Worker(notification_queue_1.NOTIFICATION_QUEUE_NAME, async (job) => {
            logger_1.default.debug(`[NotificationEventWorker] processing job ${job.id}`);
            await (0, notification_service_1.sendNotification)(job.data);
            const wsPayload = {
                userId: job.data.userId,
                type: 'NEW_NOTIFICATION',
                topic: job.data.topic,
                templateKey: job.data.templateKey,
            };
            redis_1.publisher
                .publish(exports.NOTIFICATION_CHANNEL, JSON.stringify(wsPayload))
                .then(() => {
                logger_1.default.debug(`[NotificationEventWorker] published notification to channel ${exports.NOTIFICATION_CHANNEL}`);
            })
                .catch(err => {
                logger_1.default.error(`[NotificationEventWorker] failed to publish notification to channel ${exports.NOTIFICATION_CHANNEL}`, { error: err });
            });
        }, {
            connection: bullmq_2.bullmqConnection,
            concurrency: 10,
            autorun: true,
        });
        this.worker.on('completed', job => {
            logger_1.default.debug(`[NotificationEventWorker] job ${job.id} completed`);
        });
        this.worker.on('failed', (job, err) => {
            logger_1.default.error(`[NotificationEventWorker] job ${job?.id} failed`, { error: err });
        });
        this.worker.on('error', err => {
            logger_1.default.error('[NotificationEventWorker] worker error', { error: err });
        });
    }
    async stop() {
        if (!this.worker)
            return;
        await this.worker.close();
        this.worker = null;
        logger_1.default.info('[NotificationEventWorker] stopped.');
    }
}
exports.NotificationEventWorker = NotificationEventWorker;
//# sourceMappingURL=notification-event.worker.js.map