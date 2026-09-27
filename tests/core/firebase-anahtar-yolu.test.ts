/**
 * Firebase Admin anahtar yolu ortamdan verilebilir (DENETIM-M1D-E2E-2026-09-28 §B3).
 * Dosya OKUNMAZ; yalnız yol çözümü ölçülür. DB/Redis istemez.
 */
import { readFileSync } from 'fs';
import { join, resolve } from 'path';
import { FIREBASE_ANAHTARI_VARSAYILAN, firebaseAnahtarYolu } from '../../src/core/config/firebase-anahtar-yolu';

const KOK = join(__dirname, '../..');

describe('Firebase Admin anahtar yolu', () => {
  it('varsayılan eski sabit yolla aynı: <repo>/secrets/firebase-admin-key.json', () => {
    expect(FIREBASE_ANAHTARI_VARSAYILAN).toBe(join(KOK, 'secrets/firebase-admin-key.json'));
    expect(firebaseAnahtarYolu(undefined)).toBe(FIREBASE_ANAHTARI_VARSAYILAN);
    expect(firebaseAnahtarYolu('')).toBe(FIREBASE_ANAHTARI_VARSAYILAN);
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
