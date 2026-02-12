import { createClient, RedisClientType } from 'redis';
import logger from './logger';

const isDev = process.env.NODE_ENV != 'production';
const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

export const redisOptions = {
  url: redisUrl,
};

/**
 * Ana Redis İstemcisi.
 * Bu, CACHING (GET/SET) ve PUBLISHING (PUBLISH) için kullanılacak.
 */
const redisClient = createClient({
  url: redisUrl,
  socket: {
    reconnectStrategy: isDev ? false : 1000,
  },
});

redisClient.on('error', err => {
  logger.error(`❌ Redis Client (Main/Cache) Error: ${err}`);
});

/**
 * Ayrı Subscriber İstemcisi.
 * Bu SADECE 'subscribe' komutları için kullanılacak (Worker tarafında).
 */
const subscriber = redisClient.duplicate();

subscriber.on('error', err => {
  logger.error(`❌ Redis Subscriber Error: ${err}`);
});

/**
 * Her iki istemciyi de bağlar.
 * Bu fonksiyon, 'server.ts' ve 'run-worker.ts' içinde çağrılmalı.
 */
export async function initRedis() {
  try {
    if (!redisClient.isOpen) {
      await redisClient.connect();
      logger.info('✅ Redis (Main/Cache/Publisher) connected.');
    }
    if (!subscriber.isOpen) {
      await subscriber.connect();
      logger.info('✅ Redis Subscriber connected.');
    }
  } catch (err) {
    logger.error('❌ Failed to connect to Redis', { error: err });
    process.exit(1); // Bağlantı yoksa başlama
  }
}

export type PubSubEvent<T> = {
  version: string;
  type: string;
  payload: T;
  meta: {
    ts: string;
    source: string;
  };
};
/**
 * Publisher, ana istemci ile aynıdır.
 */
export const publisher = redisClient;

/**
 * Subscriber, ayrı istemcidir.
 */
export { subscriber };

/**
 * Default export, mevcut cache kodunun bozulmaması için.
 */
export default redisClient;
