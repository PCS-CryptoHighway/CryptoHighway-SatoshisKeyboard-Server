/**
 * `npm run test:db-kilidi` — `test:prepare*` betiklerinin İLK adımı: hedef
 * `_test` ile bitmiyorsa `prisma migrate reset` / TRUNCATE hiç koşmaz (çıkış 1).
 * Yalnız host + db adı basılır; kimlik bilgisi ve `.env*` içeriği ASLA.
 */
import { testDbKilidi } from '../tests/utils/test-db-kilidi';

try {
  const { host, db } = testDbKilidi();
  // eslint-disable-next-line no-console
  console.log(`[test-db-kilidi] hedef ${db} @ ${host} — test veritabanı ✓`);
} catch (e) {
  // eslint-disable-next-line no-console
  console.error(String((e as Error).message ?? e));
  process.exit(1);
}
