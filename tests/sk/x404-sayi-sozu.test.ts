/**
 * X404 · Onay 296 Ş2 — Terminal formunun «yazılı ama okunamayan sayı» sözü (2026-11-17)
 *
 * `DENETIM-TR-ONAY-296.md` «Kesin baytlar» birebir uygulanırsa onaylıdır; bu süit Server
 * kataloğundaki baytları sha256[:12] + karakter / UTF-8 bayt sayısıyla çiviler.
 *   S1 terminal `hata.sayi` — EN c5fdbe99337f 45/47 · TR 5b9311ecc38a 50/57; yer tutucu yok
 *   S2 komşu sözler değişmez: `hata.teminat` (Onay 284) · `hata.tetik`
 *   S3 sayım: manifest `terminal` 134 · anahtar 1957 = Σ grup
 */
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '../..');
const oku = (y: string) => JSON.parse(fs.readFileSync(path.join(KOK, y), 'utf8'));
const sha = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 12);
const olcu = (s: string) => [sha(s), [...s].length, Buffer.byteLength(s, 'utf8')];

const EN_T = oku('src/content/sk/i18n/en/terminal.json');
const TR_T = oku('src/content/sk/i18n/tr/terminal.json');
const I18N = oku('src/content/sk/index.json').i18n;

describe('X404 · Onay 296 hata.sayi', () => {
  test('S1 hata.sayi — EN c5fdbe99337f 45/47 · TR 5b9311ecc38a 50/57', () => {
    expect(olcu(EN_T['hata.sayi'])).toEqual(['c5fdbe99337f', 45, 47]);
    expect(olcu(TR_T['hata.sayi'])).toEqual(['5b9311ecc38a', 50, 57]);
    expect(EN_T['hata.sayi'].normalize('NFC')).toBe(EN_T['hata.sayi']);
    expect(TR_T['hata.sayi'].normalize('NFC')).toBe(TR_T['hata.sayi']);
    expect(I18N.yerTutucu['terminal:hata.sayi']).toBeUndefined();
  });

  test('S2 komşu sözler değişmez', () => {
    expect(EN_T['hata.teminat']).toBe('Enter a margin first');
    expect(TR_T['hata.teminat']).toBe('Önce teminat gir');
    expect(EN_T['hata.tetik']).toBe('That trigger is on the wrong side of the price.');
    expect(TR_T['hata.tetik']).toBe('Bu tetik fiyatın yanlış tarafında.');
  });

  test('S3 sayım — terminal 134 · anahtar 1957 = Σ grup', () => {
    expect(I18N.grup.terminal).toBe(136); // #136 poz.sonIslem · #430 poz.entryCumle
    expect(Object.keys(EN_T)).toHaveLength(136);
    expect(Object.keys(TR_T)).toHaveLength(136);
    expect(I18N.anahtar).toBe(1968); // #136 +3 (KARAR 169) · #423 +3 (P03/P15 çağrı kartı) · #430 +1 (poz.entryCumle) · #427 +4 (seçim sonrası ücret)
    expect(I18N.anahtar).toBe(Object.values(I18N.grup as Record<string, number>).reduce((a, b) => a + b, 0));
  });
});
