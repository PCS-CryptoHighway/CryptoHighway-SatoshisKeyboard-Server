"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendRewardEvent = exports.rewardQueue = exports.REWARD_QUEUE_NAME = void 0;
const bullmq_1 = require("bullmq");
const bullmq_2 = require("../../core/config/bullmq");
const logger_1 = __importDefault(require("../../core/config/logger"));
exports.REWARD_QUEUE_NAME = 'reward-event-queue';
exports.rewardQueue = new bullmq_1.Queue(exports.REWARD_QUEUE_NAME, {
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
const sendRewardEvent = async (payload) => {
    logger_1.default.info('reward.sendEvent', { payload });
    return exports.rewardQueue.add('reward-event', payload);
};
exports.sendRewardEvent = sendRewardEvent;
//# sourceMappingURL=reward.queue.js.map