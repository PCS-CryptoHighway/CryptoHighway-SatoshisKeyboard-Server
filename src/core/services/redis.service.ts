import logger from '../config/logger';
import redisClient from '../config/redis';

/**
 * JSON veri için basit Redis önbellek servisi.
 */
export async function setCache<T>(key: string, value: T, ttlSeconds = 60): Promise<void> {
  const serialized = JSON.stringify(value);
  await redisClient.setEx(key, ttlSeconds, serialized);
}

export async function getCache<T>(key: string): Promise<T | null> {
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
  await redisClient.del(key);
}
