/**
 * TEST VERİTABANI KİLİDİ (orkestra isteği, 2026-09-27)
 *
 * Yerel DEV veritabanı (`cryptohighway_sk`) 2026-09-26 22:06–23:10 arasında
 * tohumsuz boşaldı (User/Role/Item 0; göç yeniden koşmamış → tablo
 * boşaltma türü), sebep ÖLÇÜLEMEDİ. Bu kilit o sınıfı yapısal olarak
 * kapatır: `DATABASE_URL`nin veritabanı ADI `_test` ile bitmiyorsa test
 * DURUR — kırmızı, açık mesajla. Testler yalnız `.env.test` ile ve yalnız
 * `*_test` üstünde koşar; DEV'e hiçbir test/TRUNCATE/migrate değmez.
 *
 * Dört kapı aynı fonksiyonu çağırır: jest `globalSetup` · her worker'ın
 * `setupFiles`ı (`tests/setup/test-env.ts`) · `test:prepare*` npm betikleri
 * (`scripts/test-db-kilidi.ts`, migrate reset / truncate ÖNCE) ·
 * `tests/utils/databaseReset.ts` (süit içi TRUNCATE / tam sıfırlama öncesi).
 *
 * ⚠ Kimlik bilgisi ASLA basılmaz: yalnız host + db adı (`dbHedefi`).
 *   `.env*` dosyası okunmaz; yalnız süreç ortamındaki URL değerlendirilir.
 */
import { dbHedefi } from '../../src/features/app/db-hedefi';

export const TEST_DB_SONEKI = '_test';

export function testDbAdiMi(db: string): boolean {
  return db.endsWith(TEST_DB_SONEKI);
}

/** Geçerse `{host, db}` döner; geçmezse fırlatır (mesajda kimlik bilgisi yok). */
export function testDbKilidi(url: string | undefined = process.env.DATABASE_URL): { host: string; db: string } {
  if (!url) {
    throw new Error(
      '🔴 TEST DB KİLİDİ: DATABASE_URL yok. Testler yalnız `.env.test` ile koşar ' +
        '(npm run test:izole / test:file / test:full).',
    );
  }
  const { host, db } = dbHedefi(url);
  if (!testDbAdiMi(db)) {
    throw new Error(
      `🔴 TEST DB KİLİDİ: '${db}' @ ${host} bir TEST veritabanı değil ('${TEST_DB_SONEKI}' ile bitmeli). ` +
        'Testler yalnız `.env.test` ile ve yalnız *_test üstünde koşar; DEV veritabanına ' +
        'test / TRUNCATE / migrate reset DEĞMEZ. Test durduruldu.',
    );
  }
  return { host, db };
}
