import './core/config/env';
import app from './app';
import logger from './core/config/logger';
import { WebSocketServer } from 'ws';
import http from 'http';
import { initRedis } from './core/config/redis';
import { initWebSocketServer } from './sockets/wssOnline';

const PORT = 3000;
const HOST = process.env.HOST || '0.0.0.0';

async function bootstrap() {
  let redisReady = false;
  try {
    await initRedis();
    logger.info('✅ Redis initialized.');
    redisReady = true;
  } catch (err) {
    logger.warn('⚠️ Redis could not be initialized! Continuing without Redis cache...', err);
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server });
  initWebSocketServer(wss);

  server.listen(PORT, '0.0.0.0', () => {
    logger.info(`🚀 Server is running on http://${HOST}:${PORT}`);
    if (!redisReady) {
      logger.warn('🚨 Redis not connected! Some features may not work as expected.');
    }
  });
}

bootstrap();
