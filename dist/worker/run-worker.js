"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// src/workers/run-worker.ts
const position_worker_1 = require("./position.worker");
const db_1 = __importDefault(require("../core/config/db"));
const logger_1 = __importDefault(require("../core/config/logger"));
const redis_1 = require("../core/config/redis");
const order_worker_1 = require("./order.worker");
const position_service_1 = require("../features/leverage/position/position.service");
const leaderboard_worker_1 = require("./leaderboard.worker");
const leaderboard_score_service_1 = require("../features/leaderboard/score/leaderboard.score.service");
const scheduler_1 = require("../jobs/scheduler");
(async () => {
    logger_1.default.info('[WorkerRunner] bootstrap');
    await (0, redis_1.initRedis)();
    const positionWorker = new position_worker_1.PositionWorker({ prisma: db_1.default, logger: logger_1.default, publisher: redis_1.publisher, subscriber: redis_1.subscriber });
    const orderWorker = new order_worker_1.OrderWorker({
        prisma: db_1.default,
        logger: logger_1.default,
        publisher: redis_1.publisher,
        subscriber: redis_1.subscriber,
        createPositionWithEvent: position_service_1.createPositionWithEvent,
    });
    const leaderboardWorker = new leaderboard_worker_1.LeaderboardWorker({ logger: logger_1.default, subscriber: redis_1.subscriber, applyLeaderboardScore: leaderboard_score_service_1.applyLeaderboardScore });
    await positionWorker.start();
    await orderWorker.start();
    await leaderboardWorker.start();
    (0, scheduler_1.initializeJobs)();
})();
//# sourceMappingURL=run-worker.js.map