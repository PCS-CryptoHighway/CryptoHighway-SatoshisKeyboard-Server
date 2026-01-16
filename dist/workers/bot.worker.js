"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TradingBotWorker = void 0;
const bullmq_1 = require("bullmq");
const bullmq_2 = require("../core/config/bullmq");
const logger_1 = __importDefault(require("../core/config/logger"));
const bot_queue_1 = require("../features/bot/bot.queue");
const bot_service_1 = require("../features/bot/bot.service");
/**
 * Trading Bot Worker
 * Processes bot trading jobs from the queue
 */
class TradingBotWorker {
    worker = null;
    async start() {
        logger_1.default.info('[TradingBotWorker] starting...');
        this.worker = new bullmq_1.Worker(bot_queue_1.BOT_QUEUE_NAME, async (job) => {
            return this.processJob(job);
        }, {
            connection: bullmq_2.bullmqConnection,
            concurrency: 1, // Process one job at a time
        });
        this.worker.on('completed', job => {
            logger_1.default.debug('[TradingBotWorker] job completed', { jobId: job.id });
        });
        this.worker.on('failed', (job, error) => {
            logger_1.default.error('[TradingBotWorker] job failed', {
                jobId: job?.id,
                error: error.message,
            });
        });
        this.worker.on('error', err => {
            logger_1.default.error('[TradingBotWorker] worker error', { error: err });
        });
        logger_1.default.info('[TradingBotWorker] started');
    }
    async stop() {
        if (this.worker) {
            await this.worker.close();
            this.worker = null;
            logger_1.default.info('[TradingBotWorker] stopped');
        }
    }
    async processJob(job) {
        logger_1.default.info('[TradingBotWorker] processing job', { type: job.data.type });
        switch (job.data.type) {
            case 'RUN_ALL_BOTS':
                await (0, bot_service_1.runAllBotTrades)();
                break;
            case 'RUN_SINGLE_BOT':
                if (job.data.botId) {
                    const bots = await (0, bot_service_1.getActiveBots)();
                    const bot = bots.find(b => b.id === job.data.botId);
                    if (bot) {
                        await (0, bot_service_1.executeBotTrade)(bot);
                    }
                }
                break;
            default:
                logger_1.default.warn('[TradingBotWorker] unknown job type', { type: job.data.type });
        }
    }
}
exports.TradingBotWorker = TradingBotWorker;
//# sourceMappingURL=bot.worker.js.map