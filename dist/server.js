"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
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
const binance_service_1 = require("./features/market/binance.service");
const trade_pair_service_1 = require("./features/marketplace/pair/trade.pair.service");
// LiquidationWatcher is dynamically imported during boot to avoid pulling its
// transitive dependency graph (activeMission.service → leaderboard/notification/
// memoryCore/etc.) into server.ts module-init time. An eager named import here
// caused a circular dependency where `backfillTradePairsForOwnedItems` was read
// as `undefined` from the trade_pair_service namespace before initialization
// completed (commit 23d7e2e crashed boot with "is not a function").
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
    if (process.env.BINANCE_WS_ENABLED === 'true') {
        (0, binance_service_1.startBinancePriceStream)();
    }
    // Defense-in-depth: API process also runs liquidation checks against the
    // `market:price_update` stream so margin-exhausted positions auto-close
    // even if `run-worker` (ActiveMissionWorker) is down. Dynamic import keeps
    // the watcher's heavy dependency graph out of server.ts init phase.
    if (redisReady) {
        void Promise.resolve().then(() => __importStar(require('./features/leverage/activeMission/liquidation.watcher'))).then(m => m.startLiquidationWatcher())
            .catch(err => logger_1.default.error('❌ Failed to start LiquidationWatcher', { err }));
    }
    else {
        logger_1.default.error('❌ Redis not ready, skipping LiquidationWatcher.');
    }
    server.listen(PORT, HOST, () => {
        logger_1.default.info(`🚀 Server is running on http://${HOST}:${PORT}`);
        if (!redisReady) {
            logger_1.default.warn('🚨 Redis not connected! Real-time updates via WebSocket WILL NOT WORK!');
        }
        // Drop'lardan önce alınmış item'ler için pair garantile (idempotent,
        // fire-and-forget). Auto-pair-on-drop fix yalnızca yeni drop'ları
        // kapsıyor; pre-existing inventory'nin terminal'de Owned olarak
        // görünmesi için bu backfill gerekli. Boot-critical değil — namespace
        // resolution prod'da bir kez "is not a function" attı (commit 23d7e2e
        // sonrası rebuild) ve listen callback throw etti, API 502'ye düştü.
        // Try/catch ile sarmalı: backfill başarısız olsa bile API ayakta kalır.
        try {
            const result = (0, trade_pair_service_1.backfillTradePairsForOwnedItems)();
            if (result && typeof result.catch === 'function') {
                result.catch(err => logger_1.default.error('TradePair backfill failed (non-fatal)', { err: String(err) }));
            }
        }
        catch (err) {
            logger_1.default.error('TradePair backfill not invokable (non-fatal)', { err: String(err) });
        }
    });
}
bootstrap();
//# sourceMappingURL=server.js.map