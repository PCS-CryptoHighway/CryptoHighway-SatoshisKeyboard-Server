import logger from '../config/logger';
import redisClient from '../config/redis';

/**
 * JSON veri için basit Redis önbellek servisi.
 */
export async function setCache<T>(key: string, value: T, ttlSeconds = 60): Promise<void> {
  logger.debug('cache.set.request', { key, ttlSeconds });
  const serialized = JSON.stringify(value);
  await redisClient.setEx(key, ttlSeconds, serialized);
  logger.info('cache.set.success', { key });
}

export async function getCache<T>(key: string): Promise<T | null> {
  logger.debug('cache.get.request', { key });
  const data = await redisClient.get(key);
  if (!data) return null;

  try {
    return JSON.parse(data) as T;
  } catch (err) {
    logger.error('Redis Parse Error', err);
    return null;
  }
}

export async function delCache(key: string) {
  logger.debug('cache.del.request', { key });
  await redisClient.del(key);
  logger.info('cache.del.success', { key });
}
