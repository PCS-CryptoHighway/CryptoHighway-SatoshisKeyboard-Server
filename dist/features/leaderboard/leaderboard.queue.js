"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.leaderboardQueue = exports.LEADERBOARD_QUEUE_NAME = void 0;
const bullmq_1 = require("bullmq");
const bullmq_2 = require("../../core/config/bullmq");
exports.LEADERBOARD_QUEUE_NAME = 'leaderboard_entry';
exports.leaderboardQueue = new bullmq_1.Queue(exports.LEADERBOARD_QUEUE_NAME, {
    connection: bullmq_2.bullmqConnection,
});
//# sourceMappingURL=leaderboard.queue.js.map