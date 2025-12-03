"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RewardWorker = void 0;
const bullmq_1 = require("bullmq");
const bullmq_2 = require("../core/config/bullmq");
const logger_1 = __importDefault(require("../core/config/logger"));
const reward_queue_1 = require("../features/reward/reward.queue");
const reward_service_1 = require("../features/reward/reward.service");
class RewardWorker {
    worker = null;
    async start() {
        if (this.worker)
            return;
        logger_1.default.info('[RewardWorker] starting...');
        this.worker = new bullmq_1.Worker(reward_queue_1.REWARD_QUEUE_NAME, async (job) => {
            logger_1.default.debug(`[RewardWorker] processing job ${job.id}`, { payload: job.data });
            await (0, reward_service_1.handleRewardEvent)(job.data);
        }, {
            connection: bullmq_2.bullmqConnection,
            concurrency: 10,
            autorun: true,
        });
        this.worker.on('completed', job => {
            logger_1.default.debug(`[RewardWorker] job ${job.id} completed`);
        });
        this.worker.on('failed', (job, err) => {
            logger_1.default.error(`[RewardWorker] job ${job?.id} failed`, { error: err });
        });
        this.worker.on('error', err => {
            logger_1.default.error('[RewardWorker] worker error', { error: err });
        });
    }
    async stop() {
        if (!this.worker)
            return;
        await this.worker.close();
        this.worker = null;
        logger_1.default.info('[RewardWorker] stopped.');
    }
}
exports.RewardWorker = RewardWorker;
//# sourceMappingURL=reward.worker.js.map