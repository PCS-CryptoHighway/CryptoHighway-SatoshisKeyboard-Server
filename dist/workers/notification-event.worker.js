"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationEventWorker = void 0;
const bullmq_1 = require("bullmq");
const bullmq_2 = require("../core/config/bullmq");
const logger_1 = __importDefault(require("../core/config/logger"));
const notification_service_1 = require("../features/notification/notification.service");
const notification_queue_1 = require("../features/notification/notification.queue");
class NotificationEventWorker {
    worker = null;
    async start() {
        if (this.worker)
            return;
        logger_1.default.info('[NotificationEventWorker] starting...');
        this.worker = new bullmq_1.Worker(notification_queue_1.NOTIFICATION_QUEUE_NAME, async (job) => {
            logger_1.default.debug(`[NotificationEventWorker] processing job ${job.id}`);
            await (0, notification_service_1.sendNotification)(job.data);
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