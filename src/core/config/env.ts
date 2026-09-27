import dotenv from 'dotenv';
import path from 'path';

/**
 * ORTAM YÜKLEYİCİ — her süreç giriş noktasının İLK importu (2026-09-27).
 *
 * ÖLÇÜLEN: `server.ts` bunu ilk satırda taşıyordu; `workers/run-worker.ts`
 * hiç taşımadı → worker sürecinde `REDIS_URL` boş, `redis.ts` localhost:6379'a
 * düştü (DENETIM-WORKER-ENV-2026-09-27 §B). Prisma da kurtarmaz: üretilen
 * istemcide `relativeEnvPaths.rootEnvPath: null`, yani `@prisma/client`
 * çalışma zamanında `.env` OKUMAZ; `DATABASE_URL` de yalnız buradan gelir.
 *
 * SIRALAMA: `import logger from './logger'` üstte dursaydı logger
 * `dotenv.config`tan ÖNCE doğar ve `.env`deki `LOG_LEVEL`i göremezdi —
 * import'lar her derleyicide ifadelerden önce koşar (tsx/esbuild dosya
 * başına taşır, tsc sırayı korur; ikisinde de import > ifade). Bu yüzden
 * logger burada `require` ile, dotenv'den SONRA yüklenir.
 * Kapı: `tests/core/giris-noktasi-env.test.ts`.
 */
const envPath = path.resolve(__dirname, '../../../.env');

dotenv.config({ path: envPath });

// eslint-disable-next-line @typescript-eslint/no-require-imports
const logger: typeof import('./logger').default = require('./logger').default;

logger.info(`✅ Loaded environment: ${envPath}`);
logger.info(`NODE_ENV: ${process.env.NODE_ENV || 'not set'}`);
