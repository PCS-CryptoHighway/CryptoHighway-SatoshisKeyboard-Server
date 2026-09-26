/**
 * TEST VERİTABANI KİLİDİ — testler yalnız `_test` ile biten veritabanına koşar
 * (orkestra isteği, 2026-09-27; yerel DEV `cryptohighway_sk` 22:06–23:10
 * arasında tohumsuz boşaldı, sebep ölçülemedi).
 *
 * Kural: `DATABASE_URL`nin veritabanı ADI `_test` ile bitmiyorsa test DURUR —
 * kırmızı, açık mesajla (host + db adı; kimlik bilgisi ASLA). Kilit dört
 * kapıda: jest `globalSetup` · her worker'ın `setupFiles`ı · `test:prepare*`
 * npm betikleri (migrate reset / truncate ÖNCE) · `resetTestDatabase` /
 * `truncatePublicTables` (süit içi TRUNCATE / migrate reset öncesi).
 *
 * ⚠ `.env*` içeriği OKUNMAZ, basılmaz. Bu süit yalnız sahte URL'ler ve
 *   kablo (config) metinlerini ölçer.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { TEST_DB_SONEKI, testDbAdiMi, testDbKilidi } from '../utils/test-db-kilidi';

const KOK = join(__dirname, '../..');
const oku = (p: string) => readFileSync(join(KOK, p), 'utf8');

describe('test veritabanı kilidi · kablolar', () => {
  it('K1 · jest globalSetup ve setupFiles kilidi çağırır', () => {
    const cfg = oku('jest.config.js');
    expect(cfg).toMatch(/globalSetup:\s*'<rootDir>\/tests\/setup\/test-db-kilidi\.global\.ts'/);
    expect(oku('tests/setup/test-env.ts')).toContain("require('../utils/test-db-kilidi')");
  });

  it('K2 · test:prepare ve test:prepare:light kilitten sonra koşar', () => {
    const pkg = JSON.parse(oku('package.json')) as { scripts: Record<string, string> };
    expect(pkg.scripts['test:db-kilidi']).toBe('tsx scripts/test-db-kilidi.ts');
    for (const ad of ['test:prepare', 'test:prepare:light']) {
      expect(pkg.scripts[ad]).toMatch(/^dotenv -e \.env\.test -- npm run -s test:db-kilidi && dotenv -e \.env\.test -- /);
    }
  });

  it('K3 · izole koşunun veritabanı adı `_test` ile biter', () => {
    expect(oku('scripts/test-izole.sh')).toMatch(/^DB_ADI="chw-test-izole-\$\$_test"$/m);
  });

  it('K4 · süit içi sıfırlayıcı TRUNCATE/migrate reset öncesi kilidi çağırır', () => {
    const src = oku('tests/utils/databaseReset.ts');
    expect(src).toContain("from './test-db-kilidi'");
    expect(src.split('testDbKilidi(').length - 1).toBeGreaterThanOrEqual(2);
  });
});

describe('test veritabanı kilidi · kural (sahte URL, .env okunmaz)', () => {
  it('K5 · `_test` ile bitmeyen ad DURDURUR: dev adı ve host mesajda, kimlik bilgisi ASLA', () => {
    expect(TEST_DB_SONEKI).toBe('_test');
    const dev = 'postgresql://gizliKullanici:cokGizli@Parola@127.0.0.1:5433/cryptohighway_sk';
    let mesaj = '';
    try { testDbKilidi(dev); } catch (e) { mesaj = (e as Error).message; }
    expect(mesaj).toContain("'cryptohighway_sk' @ 127.0.0.1");
    expect(mesaj).toContain('durduruldu');
    expect(mesaj).not.toContain('gizliKullanici');
    expect(mesaj).not.toContain('cokGizli');
    expect(mesaj).not.toContain('Parola');
    // Ad `_test` İÇERİYOR ama onunla BİTMİYOR → yine durur
    expect(() => testDbKilidi('postgresql://u:p@127.0.0.1:5433/cryptohighway_sk_test_yedek')).toThrow('TEST DB KİLİDİ');
    expect(() => testDbKilidi('')).toThrow('DATABASE_URL yok');
  });

  it('K6 · `_test` ile biten ad geçer (adlandırılmış test DB ve izole koşu adı)', () => {
    expect(testDbKilidi('postgresql://u:p@127.0.0.1:5433/cryptohighway_sk_test')).toEqual({ host: '127.0.0.1', db: 'cryptohighway_sk_test' });
    expect(testDbKilidi('postgresql://u:p@localhost:5433/chw-test-izole-12345_test?schema=public').db).toBe('chw-test-izole-12345_test');
    expect(testDbAdiMi('x_test')).toBe(true);
    expect(testDbAdiMi('x_testing')).toBe(false);
  });

  it('K7 · bu koşunun kendi hedefi de kilitten geçer (ortamdaki URL, basılmaz)', () => {
    const { db } = testDbKilidi();
    expect(db.endsWith('_test')).toBe(true);
  });
});
