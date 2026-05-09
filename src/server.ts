import './core/config/env';
import app from './app';
import logger from './core/config/logger';
import { WebSocketServer } from 'ws';
import http from 'http';
import { initRedis } from './core/config/redis';
import { initializeRedisSubscriptionsForWs, initWebSocketServer } from './sockets/wssOnline';
import { initializeJobs } from './jobs/scheduler';
import { startBinancePriceStream } from './features/market/binance.service';
import { backfillTradePairsForOwnedItems } from './features/marketplace/pair/trade.pair.service';
import { startLiquidationWatcher } from './features/leverage/activeMission/liquidation.watcher';

const PORT = 3000;
const HOST = process.env.HOST || '127.0.0.1'; // Lokal için 127.0.0.1 iyi

async function bootstrap() {
  let redisReady = false;
  try {
    await initRedis();
    logger.info('✅ Redis initialized.');
    redisReady = true;
  } catch (err) {
    logger.error('❌ FATAL: Redis could not be initialized! Real-time updates will fail.', {
      error: err,
    });
  }

  const server = http.createServer(app);

  const wss = new WebSocketServer({ server });

  initWebSocketServer(wss);

  if (redisReady) {
    initializeRedisSubscriptionsForWs(wss);
  } else {
    logger.error('❌ Redis not ready, skipping Redis subscriptions for WebSocket.');
  }

  // Start scheduled jobs (CoinGecko proxy, caravan, rewards, etc.)
  initializeJobs();

  if (process.env.BINANCE_WS_ENABLED === 'true') {
    startBinancePriceStream();
  }

  // Defense-in-depth: API process also runs liquidation checks against the
  // `market:price_update` stream so margin-exhausted positions auto-close
  // even if `run-worker` (ActiveMissionWorker) is down. See
  // src/features/leverage/activeMission/liquidation.watcher.ts.
  if (redisReady) {
    void startLiquidationWatcher();
  } else {
    logger.error('❌ Redis not ready, skipping LiquidationWatcher.');
  }

  server.listen(PORT, HOST, () => {
    logger.info(`🚀 Server is running on http://${HOST}:${PORT}`);
    if (!redisReady) {
      logger.warn('🚨 Redis not connected! Real-time updates via WebSocket WILL NOT WORK!');
    }
    // Drop'lardan önce alınmış item'ler için pair garantile (idempotent,
    // fire-and-forget). Auto-pair-on-drop fix yalnızca yeni drop'ları
    // kapsıyor; pre-existing inventory'nin terminal'de Owned olarak
    // görünmesi için bu backfill gerekli.
    void backfillTradePairsForOwnedItems();
  });
}

bootstrap();
