/**
 * #201 (K04) · Prisma bağlantı havuzu — süreç başına AÇIK ve YAZILI boyut.
 *
 * Kusur: `db.ts` seçeneksiz `new PrismaClient()` çağırıyordu ve depoda
 * `connection_limit` hiç geçmiyordu → havuz Prisma varsayılanı (2×CPU+1) ile,
 * nerede ve ne kadar olduğu yazılı olmadan açılıyordu. API ve worker iki ayrı
 * süreç (`ecosystem.config.js`), her biri kendi havuzunu tutar; dakikalık cron +
 * 1 sn arena tiki + 5 sn döngüler + HTTP aynı anda vurunca havuz biter ve istek
 * `pool_timeout` kadar bekleyip `P2024` ile düşer.
 *
 * Kural:
 *  - URL'de `connection_limit` ya da `pool_timeout` ZATEN varsa URL'ye
 *    dokunulmaz (kaynak: 'url') — oraya bilinçle yazılmış değer korunur.
 *  - Yoksa süreç başına değer eklenir: env `DB_CONNECTION_LIMIT_API` /
 *    `DB_CONNECTION_LIMIT_WORKER` / `DB_POOL_TIMEOUT_S` (kaynak: 'env'), o da
 *    yoksa yazılı varsayılanlar (kaynak: 'varsayilan'):
 *      api 10 · worker 5 · pool_timeout 10 sn.
 *    Gerekçe: Prisma varsayılanı 2×CPU+1 (4 çekirdekte 9) ile aynı mertebe;
 *    worker'ın HTTP yükü yok, yarısı yeter; `pool_timeout` 10 sn =
 *    `tme.service.ts` `$transaction` `maxWait: 10_000` ile hizalı.
 *  - `pgbouncer=true` yalnız `DB_PGBOUNCER=1` ise eklenir (transaction modu;
 *    üretim kilitleri `pg_try_advisory_xact_lock`, uyumlu). PgBouncer'da
 *    migrate için doğrudan URL gerekir — `schema.prisma`'ya `directUrl`
 *    EKLENMEDİ (env yoksa Prisma CLI kırılır); kurulum canlı adımıdır.
 *
 * Dönen `ozet` log içindir: parola, kullanıcı, host YOK — yalnız sayılar.
 */

export type Surec = 'api' | 'worker';
export type HavuzKaynagi = 'url' | 'env' | 'varsayilan';

export const HAVUZ_VARSAYILAN = { api: 10, worker: 5, poolTimeoutS: 10 } as const;

export interface HavuzOzeti {
  surec: Surec;
  connection_limit: number | null;
  pool_timeout: number | null;
  pgbouncer: boolean;
  kaynak: HavuzKaynagi;
}

type Ortam = Record<string, string | undefined>;

const pozitifTamsayi = (ham: string | undefined): number | undefined => {
  if (ham == null || ham.trim() === '') return undefined;
  const n = Number(ham);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

export function surecOku(env: Ortam): Surec {
  return env.SK_SUREC === 'worker' ? 'worker' : 'api';
}

export function havuzUrl(url: string, surec: Surec, env: Ortam): { url: string; ozet: HavuzOzeti } {
  const u = new URL(url);
  const p = u.searchParams;
  const pgbouncer = env.DB_PGBOUNCER === '1';

  if (p.has('connection_limit') || p.has('pool_timeout')) {
    return {
      url,
      ozet: {
        surec,
        connection_limit: pozitifTamsayi(p.get('connection_limit') ?? undefined) ?? null,
        pool_timeout: pozitifTamsayi(p.get('pool_timeout') ?? undefined) ?? null,
        pgbouncer: p.get('pgbouncer') === 'true',
        kaynak: 'url',
      },
    };
  }

  const envLimit = pozitifTamsayi(surec === 'worker' ? env.DB_CONNECTION_LIMIT_WORKER : env.DB_CONNECTION_LIMIT_API);
  const envTimeout = pozitifTamsayi(env.DB_POOL_TIMEOUT_S);
  const limit = envLimit ?? HAVUZ_VARSAYILAN[surec];
  const timeout = envTimeout ?? HAVUZ_VARSAYILAN.poolTimeoutS;

  p.set('connection_limit', String(limit));
  p.set('pool_timeout', String(timeout));
  if (pgbouncer) p.set('pgbouncer', 'true');

  return {
    url: u.toString(),
    ozet: {
      surec,
      connection_limit: limit,
      pool_timeout: timeout,
      pgbouncer,
      kaynak: envLimit != null || envTimeout != null ? 'env' : 'varsayilan',
    },
  };
}
