"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BOT_QUEUE_NAME = void 0;
exports.getBotQueue = getBotQueue;
exports.enqueueBotExecution = enqueueBotExecution;
const bullmq_1 = require("bullmq");
const bullmq_2 = require("../../core/config/bullmq");
exports.BOT_QUEUE_NAME = 'bot-trading';
/**
 * Bot trading queue for scheduled execution
 */
let botQueue = null;
function getBotQueue() {
    if (!botQueue) {
        botQueue = new bullmq_1.Queue(exports.BOT_QUEUE_NAME, {
            connection: bullmq_2.bullmqConnection,
            defaultJobOptions: {
                removeOnComplete: 100,
                removeOnFail: 50,
                attempts: 1, // No retry - bots will run again on next schedule
            },
        });
    }
    return botQueue;
}
/**
 * Enqueue a bot execution job
 */
async function enqueueBotExecution(data) {
    const queue = getBotQueue();
    await queue.add(data.type, data, {
        jobId: `${data.type}_${Date.now()}`,
    });
}
//# sourceMappingURL=bot.queue.js.map