/**
 * X288c · Onay 286 Server sözleri + NOT-9 ayna deliği (2026-11-15)
 *
 * `DENETIM-TR-ONAY-286.md` «Kesin baytlar» birebir uygulanırsa onaylıdır; bu süit
 * Server kataloğundaki baytları sha256[:12] + karakter / UTF-8 bayt sayısıyla çiviler.
 *   S1 (A1) terminal `k.toplamDipnot` — web `order.jupiterCompare`, yer tutucu `{{p1}}` (iOS `%@`)
 *   S2 (A2) rozet `cevrimdisiSayisi` — web `feed.offlineCount`, `{{p1}}`; EN ve TR aynı belirteç
 *   S3 (NOT-9) terminal `hata.teminat` — iOS'ta vardı, Server evinde yoktu (Onay 284 baytı)
 *   S4 sayım: manifest `terminal` 133 · `rozet` 7 · anahtar = Σ grup; yer tutucu ilanı tek `%@`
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
const EN_R = oku('src/content/sk/i18n/en/rozet.json');
const TR_R = oku('src/content/sk/i18n/tr/rozet.json');
const I18N = oku('src/content/sk/index.json').i18n;

describe('X288c · Onay 286 sözleri', () => {
  test('S1 (A1) k.toplamDipnot — EN 85d279d7da2f 119/119 · TR 0e15d9373ec8 121/134 (Onay 287 2c: «artı ödünç» → «artı borçlanma»; Onay 286 baytı 9b6a3bedf31e)', () => {
    expect(olcu(EN_T['k.toplamDipnot'])).toEqual(['85d279d7da2f', 119, 119]);
    expect(olcu(TR_T['k.toplamDipnot'])).toEqual(['0e15d9373ec8', 121, 134]);
  });

  test('S2 (A2) cevrimdisiSayisi — EN a20a75ba29af 14/14 · TR b4f9eca205cf 17/20', () => {
    expect(olcu(EN_R.cevrimdisiSayisi)).toEqual(['a20a75ba29af', 14, 14]);
    expect(olcu(TR_R.cevrimdisiSayisi)).toEqual(['b4f9eca205cf', 17, 20]);
  });

  test('S3 (NOT-9) hata.teminat — iOS baytı (Onay 284)', () => {
    expect(EN_T['hata.teminat']).toBe('Enter a margin first');
    expect(TR_T['hata.teminat']).toBe('Önce teminat gir');
  });

  test('S4 sayım ve yer tutucu ilanı (X404 · Onay 296 `hata.sayi`: terminal 133 → 134)', () => {
    expect(I18N.grup.terminal).toBe(136); // #136 poz.sonIslem · #430 poz.entryCumle
    expect(I18N.grup.rozet).toBe(7);
    expect(Object.keys(EN_T)).toHaveLength(136);
    expect(Object.keys(TR_T)).toHaveLength(136);
    expect(Object.keys(EN_R)).toHaveLength(7);
    expect(I18N.anahtar).toBe(Object.values(I18N.grup as Record<string, number>).reduce((a, b) => a + b, 0));
    for (const k of ['terminal:k.toplamDipnot', 'rozet:cevrimdisiSayisi']) expect(I18N.yerTutucu[k]).toEqual({ en: ['%@'], tr: ['%@'] });
    expect(I18N.yerTutucu['terminal:hata.teminat']).toBeUndefined();
  });
});
