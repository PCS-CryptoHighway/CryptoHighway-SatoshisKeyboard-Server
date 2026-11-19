/**
 * #322 · Apple Root CA klasörü çözümü (DB yok).
 *
 * R1 repo .cer'leri bilinen SHA-256 (macOS kök deposu DER; DURUM «Apple Root CA — kapandı»)
 * R2 `APPLE_ROOT_CA_DIR` verilince o döner
 * R3 `SECRETS_DIR` boş bir klasörü gösterince repo yoluna düşer
 * R4 `SECRETS_DIR/apple-root-ca/*.cer` varsa o döner (repo .cer'lerinin kopyası)
 * R5 kaynak: çözücü `firebase` / `readFileSync` içermez (yalnız yol bilir)
 */
import { createHash } from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { APPLE_ROOT_CA_REPO, appleRootCaKlasoru } from '../../src/core/config/apple-root-ca-yolu';

const KOK = path.resolve(__dirname, '..', '..');
const SHA = {
  'AppleRootCA-G2.cer': 'c2b9b042dd57830e7d117dac55ac8ae19407d38e41d88f3215bc3a890444a050',
  'AppleRootCA-G3.cer': '63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179',
} as const;
const sha256 = (p: string) => createHash('sha256').update(fs.readFileSync(p)).digest('hex');

let gecici: string;
beforeAll(() => {
  gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'x322-'));
});
afterAll(() => {
  fs.rmSync(gecici, { recursive: true, force: true });
});

describe('#322 Apple Root CA yolu', () => {
  it('R1 · repo .cer SHA-256 bilinen değerlere eşit', () => {
    expect(APPLE_ROOT_CA_REPO).toBe(path.join(KOK, 'assets/apple-root-ca'));
    for (const [ad, beklenen] of Object.entries(SHA)) {
      expect({ ad, sha: sha256(path.join(APPLE_ROOT_CA_REPO, ad)) }).toEqual({ ad, sha: beklenen });
    }
  });

  it('R2 · APPLE_ROOT_CA_DIR verilince o döner', () => {
    const k = path.join(gecici, 'acik');
    expect(appleRootCaKlasoru({ APPLE_ROOT_CA_DIR: k, SECRETS_DIR: gecici })).toBe(path.resolve(k));
  });

  it('R3 · SECRETS_DIR boş klasörü gösterince repo yoluna düşer', () => {
    const bos = path.join(gecici, 'bos-sirlar');
    fs.mkdirSync(path.join(bos, 'apple-root-ca'), { recursive: true });
    const once = process.env.SECRETS_DIR;
    process.env.SECRETS_DIR = bos;
    try {
      expect(appleRootCaKlasoru({})).toBe(APPLE_ROOT_CA_REPO);
    } finally {
      if (once === undefined) delete process.env.SECRETS_DIR;
      else process.env.SECRETS_DIR = once;
    }
  });

  it('R4 · SECRETS_DIR/apple-root-ca içinde .cer varsa o döner', () => {
    const dolu = path.join(gecici, 'dolu-sirlar');
    const hedef = path.join(dolu, 'apple-root-ca');
    fs.mkdirSync(hedef, { recursive: true });
    for (const ad of Object.keys(SHA)) fs.copyFileSync(path.join(APPLE_ROOT_CA_REPO, ad), path.join(hedef, ad));
    const once = process.env.SECRETS_DIR;
    process.env.SECRETS_DIR = dolu;
    try {
      expect(appleRootCaKlasoru({})).toBe(hedef);
    } finally {
      if (once === undefined) delete process.env.SECRETS_DIR;
      else process.env.SECRETS_DIR = once;
    }
  });

  it('R5 · çözücü dosya içeriği okumaz, Firebase\'e bakmaz', () => {
    const kaynak = fs.readFileSync(path.join(KOK, 'src/core/config/apple-root-ca-yolu.ts'), 'utf8');
    const kod = kaynak.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    expect(kod.length).toBeGreaterThan(200); // VAKUM
    expect(kod).not.toMatch(/firebase/i);
    expect(kod).not.toMatch(/readFileSync/);
  });

  it('R6 · sunucu doğrulayıcısı aynı çözümü kullanır: SECRETS_DIR boşken Root CA yok demez', async () => {
    const bos = path.join(gecici, 'bos-sirlar-r6');
    fs.mkdirSync(path.join(bos, 'apple-root-ca'), { recursive: true });
    const once = process.env.SECRETS_DIR;
    process.env.SECRETS_DIR = bos;
    try {
      let hata: unknown;
      const uyarilar: string[] = [];
      await jest.isolateModulesAsync(async () => {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const logger = require('../../src/core/config/logger').default;
        const spy = jest.spyOn(logger, 'warn').mockImplementation((...a: unknown[]) => {
          uyarilar.push(String(a[0]));
          return logger;
        });
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const v = require('../../src/features/store-provider/apple.jws-verifier');
        try {
          await v.verifyAndDecodeTransaction('gecersiz.jws.yuk');
        } catch (e) {
          hata = e;
        }
        spy.mockRestore();
      });
      expect(hata).toBeDefined(); // VAKUM: doğrulayıcı gerçekten çağrıldı (yük geçersiz)
      expect(String((hata as Error)?.message ?? hata)).not.toMatch(/Root CA sertifikası yok/);
      expect(uyarilar.filter((u) => u.includes('Apple Root CA dosyası bulunamadı'))).toEqual([]);
    } finally {
      if (once === undefined) delete process.env.SECRETS_DIR;
      else process.env.SECRETS_DIR = once;
    }
  });
});
