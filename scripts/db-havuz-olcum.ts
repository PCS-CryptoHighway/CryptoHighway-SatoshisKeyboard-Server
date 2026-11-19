/**
 * #201 (K04) · bağlantı havuzu ölçümü — N eşzamanlı `$transaction` + `pg_sleep`.
 *
 * Yazar: efektif havuz (`db.havuz` özeti), `pg_stat_activity`'de bu DB'ye açık
 * bağlantıların tepe sayısı, Prisma `P2024` (pool timeout) sayısı.
 *
 * Yalnız `_test` sonlu DB'de koşar (`tests/utils/test-db-kilidi.ts`); başka
 * hedefi reddeder. Veri YAZMAZ (yalnız `SELECT pg_sleep`).
 *
 * Koşu (örnek, iniş zinciri):
 *   DB_CONNECTION_LIMIT_API=5 DB_POOL_TIMEOUT_S=2 npx dotenv -e .env.test -- \
 *     npx tsx scripts/db-havuz-olcum.ts --es 20 --uyku 3
 * Beklenen: tepe bağlantı ≤ limit + 1 (ölçüm sorgusu), aşırı yükte P2024 > 0.
 */
import { testDbKilidi } from '../tests/utils/test-db-kilidi';

const arg = (ad: string, varsayilan: number): number => {
  const i = process.argv.indexOf(`--${ad}`);
  const n = i >= 0 ? Number(process.argv[i + 1]) : NaN;
  return Number.isFinite(n) && n > 0 ? n : varsayilan;
};

async function main() {
  const { db } = testDbKilidi(); // _test değilse fırlatır
  const { havuzUrl, surecOku } = await import('../src/core/config/db-havuz');
  const ozet = havuzUrl(process.env.DATABASE_URL as string, surecOku(process.env), process.env).ozet;
  const prisma = (await import('../src/core/config/db')).default;
  const { PrismaClient } = await import('@prisma/client');
  // Ölçüm sorgusu AYRI istemciden (havuzu işgal etmesin); limit 1.
  const olcumUrl = new URL(process.env.DATABASE_URL as string);
  olcumUrl.searchParams.set('connection_limit', '1');
  const olcer = new PrismaClient({ datasources: { db: { url: olcumUrl.toString() } } });

  const es = arg('es', 20);
  const uyku = arg('uyku', 3);
  let tepe = 0;
  let calisiyor = true;
  const izle = (async () => {
    while (calisiyor) {
      const r = await olcer.$queryRaw<Array<{ n: bigint }>>`
        SELECT count(*)::bigint AS n FROM pg_stat_activity WHERE datname = ${db} AND pid <> pg_backend_pid()`;
      tepe = Math.max(tepe, Number(r[0]?.n ?? 0));
      await new Promise((c) => setTimeout(c, 100));
    }
  })();

  const sonuc = await Promise.allSettled(
    Array.from({ length: es }, () => prisma.$transaction(async (tx) => tx.$queryRaw`SELECT pg_sleep(${uyku})`)),
  );
  calisiyor = false;
  await izle;

  const p2024 = sonuc.filter(
    (s) => s.status === 'rejected' && (s.reason as { code?: string })?.code === 'P2024',
  ).length;
  const basarili = sonuc.filter((s) => s.status === 'fulfilled').length;
  // eslint-disable-next-line no-console
  console.log(JSON.stringify({ db, havuz: ozet, eszamanli: es, uykuSn: uyku, tepeBaglanti: tepe, basarili, p2024, digerHata: es - basarili - p2024 }));
  await olcer.$disconnect();
  await prisma.$disconnect();
}

main().catch((e) => {
  // eslint-disable-next-line no-console
  console.error(String((e as Error)?.message ?? e));
  process.exit(1);
});
