import redisClient from '../config/redis';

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
    // parse hatası olursa null dön (veya istersen error fırlat)
    return null;
  }
}
