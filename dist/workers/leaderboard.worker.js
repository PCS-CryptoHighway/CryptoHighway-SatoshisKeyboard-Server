"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.LeaderboardWorker = void 0;
const logger_1 = __importDefault(require("../core/config/logger"));
const leaderboard_queue_1 = require("../features/leaderboard/leaderboard.queue");
const bullmq_1 = require("bullmq");
const bullmq_2 = require("../core/config/bullmq");
const leaderboard_handler_1 = require("../features/leaderboard/leaderboard.handler");
class LeaderboardWorker {
    worker = null;
    async start() {
        if (this.worker)
            return;
        logger_1.default.info('[LeaderboardWorker] starting...');
        this.worker = new bullmq_1.Worker(leaderboard_queue_1.LEADERBOARD_QUEUE_NAME, async (job) => {
            logger_1.default.debug(`[LeaderboardWorker] processing job ${job.id}`, {
                kind: job.data.kind,
                userId: job.data.userId,
            });
            await (0, leaderboard_handler_1.handleLeaderboardJob)(job.data);
        }, {
            connection: bullmq_2.bullmqConnection,
            concurrency: 10,
            autorun: true,
        });
        this.worker.on('completed', job => {
            logger_1.default.debug(`[LeaderboardWorker] job ${job.id} completed`);
        });
        this.worker.on('failed', (job, err) => {
            logger_1.default.error(`[LeaderboardWorker] job ${job?.id} failed`, { error: err });
        });
        this.worker.on('error', err => {
            logger_1.default.error('[LeaderboardWorker] worker error', { error: err });
        });
    }
    async stop() {
        if (!this.worker)
            return;
        await this.worker.close();
        this.worker = null;
        logger_1.default.info('[LeaderboardWorker] stopped.');
    }
}
exports.LeaderboardWorker = LeaderboardWorker;
//# sourceMappingURL=leaderboard.worker.js.map