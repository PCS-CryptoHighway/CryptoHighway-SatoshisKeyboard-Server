import { createClient } from 'redis';
import logger from './logger';

const isDev = process.env.NODE_ENV != 'production';

/**
 * Paylaşılan Redis istemcisi. Prod ortamda daha agresif yeniden bağlanma stratejisi uygular.
 */
const redisClient = createClient({
  url: process.env.REDIS_URL || 'redis://localhost:6379',
  socket: {
    reconnectStrategy: isDev ? false : 1000,
  },
});

redisClient.on('error', err => {
  logger.error(`❌ Redis Client Error: ${err}`);
});

redisClient.on('connect', () => {
  logger.info('✅ Redis connected successfully.');
});

export async function initRedis() {
  if (!redisClient.isOpen) {
    await redisClient.connect();
  }
}

export default redisClient;
