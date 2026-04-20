"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("./core/config/env");
const app_1 = __importDefault(require("./app"));
const logger_1 = __importDefault(require("./core/config/logger"));
const ws_1 = require("ws");
const http_1 = __importDefault(require("http"));
const redis_1 = require("./core/config/redis");
const wssOnline_1 = require("./sockets/wssOnline");
const scheduler_1 = require("./jobs/scheduler");
const PORT = 3000;
const HOST = process.env.HOST || '127.0.0.1'; // Lokal için 127.0.0.1 iyi
async function bootstrap() {
    let redisReady = false;
    try {
        await (0, redis_1.initRedis)();
        logger_1.default.info('✅ Redis initialized.');
        redisReady = true;
    }
    catch (err) {
        logger_1.default.error('❌ FATAL: Redis could not be initialized! Real-time updates will fail.', {
            error: err,
        });
    }
    const server = http_1.default.createServer(app_1.default);
    const wss = new ws_1.WebSocketServer({ server });
    (0, wssOnline_1.initWebSocketServer)(wss);
    if (redisReady) {
        (0, wssOnline_1.initializeRedisSubscriptionsForWs)(wss);
    }
    else {
        logger_1.default.error('❌ Redis not ready, skipping Redis subscriptions for WebSocket.');
    }
    // Start scheduled jobs (CoinGecko proxy, caravan, rewards, etc.)
    (0, scheduler_1.initializeJobs)();
    server.listen(PORT, HOST, () => {
        logger_1.default.info(`🚀 Server is running on http://${HOST}:${PORT}`);
        if (!redisReady) {
            logger_1.default.warn('🚨 Redis not connected! Real-time updates via WebSocket WILL NOT WORK!');
        }
    });
}
bootstrap();
//# sourceMappingURL=server.js.map