"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.marketOrderQueue = exports.MARKET_ORDER_QUEUE_NAME = void 0;
const bullmq_1 = require("bullmq");
const redis_1 = require("../../../core/config/redis");
exports.MARKET_ORDER_QUEUE_NAME = 'market-order-queue';
exports.marketOrderQueue = new bullmq_1.Queue(exports.MARKET_ORDER_QUEUE_NAME, {
    connection: redis_1.redisOptions,
});
//# sourceMappingURL=market.order.queue.js.map