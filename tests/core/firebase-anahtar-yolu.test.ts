/**
 * Firebase Admin anahtar yolu ortamdan verilebilir (DENETIM-M1D-E2E-2026-09-28 §B3).
 * Dosya OKUNMAZ; yalnız yol çözümü ölçülür. DB/Redis istemez.
 */
import { readFileSync } from 'fs';
import { join, resolve } from 'path';
import { firebaseAnahtarYolu } from '../../src/core/config/firebase-anahtar-yolu';
import { SIR_KLASORU_VARSAYILAN, sirKlasoru } from '../../src/core/config/sir-klasoru';

const KOK = join(__dirname, '../..');

describe('Firebase Admin anahtar yolu', () => {
  it('varsayılan eski sabit yolla aynı: <repo>/secrets/firebase-admin-key.json', () => {
    expect(SIR_KLASORU_VARSAYILAN).toBe(join(KOK, 'secrets'));
    const eski = join(KOK, 'secrets/firebase-admin-key.json');
    expect(firebaseAnahtarYolu(undefined, SIR_KLASORU_VARSAYILAN)).toBe(eski);
    expect(firebaseAnahtarYolu('', SIR_KLASORU_VARSAYILAN)).toBe(eski);
  });

  it('SECRETS_DIR tabanı: dosyaya özel değişken yoksa klasörden', () => {
    // `undefined` varsayılan parametreyi (process.env.SECRETS_DIR) tetikler; "boş" = ''.
    expect(sirKlasoru('')).toBe(SIR_KLASORU_VARSAYILAN);
    expect(sirKlasoru(' ')).toBe(SIR_KLASORU_VARSAYILAN);
    expect(sirKlasoru('../Server/secrets')).toBe(resolve(process.cwd(), '../Server/secrets'));
    expect(firebaseAnahtarYolu(undefined, '/s')).toBe('/s/firebase-admin-key.json');
    expect(firebaseAnahtarYolu('/x/k.json', '/s')).toBe('/x/k.json');
  });

  it('src/ altında sabit `../secrets` yolu kalmadı (aynı türün taraması)', () => {
    const { execSync } = require('child_process') as typeof import('child_process');
    const isabet = execSync(`git grep -n "secrets/" -- src || true`, { cwd: KOK, encoding: 'utf8' })
      .split('\n')
      // yorum satırı (` *` / `//`) kusuru ANLATIR, taşımaz
      .filter((s) => !/^[^:]+:\d+:\s*(\*|\/\/)/.test(s))
      .filter((s) => /path\.resolve\(__dirname|require\(['"][./]+secrets/.test(s))
      .filter((s) => !s.startsWith('src/core/config/sir-klasoru.ts:'));
    expect(isabet).toEqual([]);
  });

  it('ortam değeri: mutlak aynen, göreli çalışma dizinine göre', () => {
    expect(firebaseAnahtarYolu('/x/y/k.json')).toBe('/x/y/k.json');
    expect(firebaseAnahtarYolu('../Server/secrets/firebase-admin-key.json')).toBe(
      resolve(process.cwd(), '../Server/secrets/firebase-admin-key.json'),
    );
  });

  it('firebase.ts sabit göreli require taşımaz', () => {
    const kod = readFileSync(join(KOK, 'src/core/config/firebase.ts'), 'utf8');
    expect(kod).not.toMatch(/require\(['"][./]+secrets\//);
    expect(kod).toMatch(/require\(firebaseAnahtarYolu\(\)\)/);
  });
});
