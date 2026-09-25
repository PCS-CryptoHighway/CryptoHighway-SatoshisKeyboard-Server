import type { RedisOptions } from 'bullmq';

/**
 * BullMQ'nun Redis bağlantısı — tek kaynak (2026-09-26)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * ⚠ ÖLÇÜLEN KUSUR: bu dosya yalnız `REDIS_HOST`/`REDIS_PORT` okuyordu (yoksa
 *   localhost:6379); `redis.ts` ise `REDIS_URL` okuyor. `.env.example` ikisini
 *   "alternatif" diye tanımlıyor ama BullMQ `REDIS_URL`i görmüyordu ⇒ yerelde
 *   kuyruklar uygulamanın Redis'i (6380) yerine başka bir Redis'e (6379)
 *   gidiyordu; analitik kuyruğu bir Redis'e üretip ötekinden tüketiyordu.
 *
 *  · `REDIS_HOST` VARSA: bugünkü davranış aynen (host · port · parola).
 *  · `REDIS_HOST` YOKSA: `REDIS_URL`den türer — `redis.ts` ile aynı kaynak,
 *    aynı varsayılan (`redis://localhost:6379`).
 *
 * ⚠ TEST AD ALANI: testler olay kuyruğa atar (misafir açılışı → USER_CREATED
 *   …). Aynı Redis'i yerel dev worker'ı da dinliyorsa test olayı DEV
 *   veritabanında işlenir (ölçüldü: `UserRewardCampaign_userId_fkey`, başarısız
 *   kümesinin tamamı test fikstürü). `NODE_ENV=test`te BullMQ ayrı bir Redis
 *   db'sine (`BULLMQ_TEST_DB`) yazar; dev worker o db'yi dinlemez. `prefix`
 *   yerine db: tek yerde, her Queue/Worker'ı kendiliğinden kapsar
 *   (ioredis `keyPrefix` BullMQ'da yasak).
 *
 * Her Queue/Worker bağlantısını BURADAN alır
 * (`tests/core/bullmq-baglantisi.test.ts` B6).
 */

/** Test ortamındaki BullMQ db'si — Redis'in varsayılan 16 db'sinin sonuncusu. */
export const BULLMQ_TEST_DB = 15;

type Ortam = NodeJS.ProcessEnv;

const VARSAYILAN_URL = 'redis://localhost:6379';

/** `redis://[kullanıcı:parola@]host[:port][/db]` → ioredis seçenekleri. */
function urlden(url: string): RedisOptions {
  const u = new URL(url);
  const c: RedisOptions = {
    host: u.hostname,
    port: u.port ? Number(u.port) : 6379,
  };
  if (u.username) c.username = decodeURIComponent(u.username);
  if (u.password) c.password = decodeURIComponent(u.password);
  const db = u.pathname.replace(/^\//, '');
  if (db) c.db = Number(db);
  if (u.protocol === 'rediss:') c.tls = {};
  return c;
}

function testAyrimi(c: RedisOptions, env: Ortam): RedisOptions {
  return env.NODE_ENV === 'test' ? { ...c, db: BULLMQ_TEST_DB } : c;
}

export function bullmqBaglantisi(env: Ortam = process.env): RedisOptions {
  const c: RedisOptions = env.REDIS_HOST
    ? {
        host: env.REDIS_HOST,
        port: parseInt(env.REDIS_PORT || '6379'),
        password: env.REDIS_PASSWORD,
      }
    : urlden(env.REDIS_URL || VARSAYILAN_URL);
  return testAyrimi(c, env);
}

/**
 * `REDIS_URL` hedefli kuyruklar (piyasa dağıtımı, analitik worker'ı) bugün
 * `redisOptions` ile URL'ye bağlanıyordu; hedefleri DEĞİŞMEZ, yalnız test
 * ayrımını kazanırlar.
 */
export function bullmqUrlBaglantisi(env: Ortam = process.env): RedisOptions {
  return testAyrimi(urlden(env.REDIS_URL || VARSAYILAN_URL), env);
}

export const bullmqConnection: RedisOptions = bullmqBaglantisi();
export const bullmqUrlConnection: RedisOptions = bullmqUrlBaglantisi();
