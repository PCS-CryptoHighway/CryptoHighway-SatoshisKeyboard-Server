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
 * İLK bağlantı için beklenecek azami süre (ms).
 *
 * NEDEN VAR (2026-08-05, ölçülerek): üretimde `reconnectStrategy` sabit 1000 ms
 * olduğu için `connect()` başarısız olduğunda REDDETMEZ — sonsuza kadar yeniden
 * dener. Ölçüm: Redis kapalıyken `NODE_ENV=production` ile `connect()` 6 sn
 * boyunca ne çözüldü ne reddedildi (dev'de, strateji `false` iken 1 ms'de
 * reddediyor). Sonuç: Redis boot anında kısa süre düşse `bootstrap()` askıda
 * kalıyor, `server.listen` HİÇ çağrılmıyor ve API portu açmıyordu — nginx her
 * isteğe 502 döner, yani kayıt da satın alma da tamamen durur.
 *
 * Bu süre yalnızca AÇILIŞTAKİ ilk beklemeyi sınırlar. İstemci arka planda
 * yeniden denemeye devam eder; sunucu ise `redisReady=false` ile ayağa kalkar.
 * Bu durum sessiz değildir: `/health` Redis'i `error` olarak bildirir ve 503
 * döner.
 *
 * Ortam değişkeniyle ayarlanabilir olması hem operasyon için (yavaş ağlar) hem
 * de bu davranışı testte saniyelerce beklemeden ölçebilmek içindir.
 */
function initialConnectTimeoutMs(): number {
  const raw = Number(process.env.REDIS_CONNECT_TIMEOUT_MS);
  return Number.isFinite(raw) && raw > 0 ? raw : 10_000;
}

/**
 * Bir bağlantı denemesini süreyle sınırlar.
 *
 * NEDEN `attempt.catch(() => {})`: süre dolup yarışı zaman aşımı kazandıktan
 * SONRA bağlantı sözü reddederse sahibi kalmaz; Node (v15+) sahipsiz reddi
 * ölümcül sayar ve süreci düşürür. Boş yakalayıcı sözün sahibini belirler,
 * hata zaten `error` olay dinleyicisinde loglanır.
 */
async function connectWithin(label: string, attempt: Promise<unknown>, ms: number) {
  attempt.catch(() => {});
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      attempt,
      new Promise((_resolve, reject) => {
        timer = setTimeout(
          () => reject(new Error(`Redis ${label} connect timed out after ${ms}ms`)),
          ms,
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Her iki istemciyi de bağlar.
 * Bu fonksiyon, 'server.ts' ve 'run-worker.ts' içinde çağrılmalı.
 *
 * NEDEN `process.exit` YOK (2026-08-05): burası paylaşılan bir altyapı
 * modülüdür; süreci öldürme kararı ÇAĞIRANA aittir. Eski hâlde `server.ts`
 * içindeki "Redis yoksa degrade modda devam et" yolu — try/catch'i, üç ayrı
 * `redisReady` dalı ve `/health` raporlaması dahil — ULAŞILAMAZ ÖLÜ KODDU:
 * hata buradan dışarı hiç çıkmıyordu. Üstelik pm2 `max_restarts: 10` +
 * `min_uptime: 10s` ile yapılandırılmış; ardışık 10 hızlı çöküş process'i
 * "errored" durumuna sokar ve PM2 bir daha BAŞLATMAZ — Redis dakikalar sonra
 * dönse bile API elle müdahale edilene kadar ölü kalırdı.
 */
export async function initRedis() {
  try {
    if (!redisClient.isOpen) {
      await connectWithin('main', redisClient.connect(), initialConnectTimeoutMs());
      logger.info('✅ Redis (Main/Cache/Publisher) connected.');
    }
    if (!subscriber.isOpen) {
      await connectWithin('subscriber', subscriber.connect(), initialConnectTimeoutMs());
      logger.info('✅ Redis Subscriber connected.');
    }
  } catch (err) {
    logger.error('❌ Failed to connect to Redis', { error: err });
    throw err;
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
