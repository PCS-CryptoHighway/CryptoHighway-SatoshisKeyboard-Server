/**
 * Onay 289 · Server içerik baytları (2026-11-16)
 *
 * `DENETIM-TR-ONAY-289.md` «Kesin baytlar» birebir uygulanırsa onaylıdır; bu süit
 * Server evindeki baytları sha256[:12] + karakter / UTF-8 bayt sayısıyla çiviler.
 *   (1c) harita ipuçları `harita.a11y.opens.{TERMINAL,STORE}` — ipucu CARAVAN sayfasını açar, TR adı
 *        «Caravan» (KARAR 165) kesmeyle ek alır; EN değişmez (NOT-3). iOS `Harita.strings` aynı baytı
 *        taşımalı: `tests/icerik/envanter-haritasi-nobet.test.ts` YASA-13 iki depoyu birebir bağlar.
 *   (1d) kanal `TERMINAL_CARAVAN` TR adı = EN `Terminal Caravan` (iki parça da ad; Onay 288 NOT-4 RET'i KARAR 165 ile kalkar).
 *   (3c) ⓘ `manip.position.nasil[0]` — pozisyonun gold'u bedeldir (KARAR 133; kardeş `lfa.plus` «Bedel:»):
 *        yalnız ilk kelime «Maliyet:» → «Bedel:»; mühür `info-tr-onay.json` aynı commit. Çanta «MALİYET» ve
 *        pozisyon «BEDEL» katalog satırları bayt 0.
 */
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { ISKELET } from '../../src/content/envanter-haritasi/envanter-haritasi.icerik';

const KANAL = fs.readFileSync(path.resolve(__dirname, '../../src/features/user/item/kanal-haritasi.ts'), 'utf8');

const sha = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 12);
const olcu = (s: string) => [sha(s), [...s].length, Buffer.byteLength(s, 'utf8')];
const iskelet = (k: string) => ISKELET.find((m) => m.anahtar === k)!;

describe('Onay 289 · Server içerik baytları', () => {
  test("(1c-T) harita.a11y.opens.TERMINAL — EN d482810facea · TR «Terminal Caravan'ı açar» 35888f127b06 23/25", () => {
    expect(olcu(iskelet('harita.a11y.opens.TERMINAL').en)).toEqual(['d482810facea', 26, 26]);
    expect(olcu(iskelet('harita.a11y.opens.TERMINAL').tr)).toEqual(['35888f127b06', 23, 25]);
  });

  test("(1c-S) harita.a11y.opens.STORE — EN 7b2675d319cc · TR «Terminal Caravan'ın nakit rafını açar» 36fca14d3776 37/41", () => {
    expect(olcu(iskelet('harita.a11y.opens.STORE').en)).toEqual(['7b2675d319cc', 39, 39]);
    expect(olcu(iskelet('harita.a11y.opens.STORE').tr)).toEqual(['36fca14d3776', 37, 41]);
  });

  test('(1d) TERMINAL_CARAVAN kanalı — TR ad = EN Terminal Caravan 4957e2a84230 16/16 (eski Terminal Kervanı f0b049180587)', () => {
    const m = KANAL.match(/en: \{\s*ad: '(Terminal Caravan)',[\s\S]{0,200}?tr: \{\s*ad: '([^']+)',/);
    expect(m).not.toBeNull();
    expect(olcu(m![1])).toEqual(['4957e2a84230', 16, 16]);
    expect(olcu(m![2])).toEqual(['4957e2a84230', 16, 16]);
    expect(KANAL).not.toContain('Terminal Kervanı');
  });

  test('(3c) ⓘ manip.position.nasil[0] — TR «Bedel: …» 2a6e66bb7361 388/418 + mühür; EN 18571e9507e0 değişmez; m3 satırları 0', () => {
    const oku = (y: string) => JSON.parse(fs.readFileSync(path.resolve(__dirname, '../..', y), 'utf8'));
    const tr = oku('src/content/sk/info-tr/manip.icerik.tr.json').sayfalar['manip.position'].nasil as string[];
    const en = oku('src/content/sk/info/manip.icerik.json').sayfalar['manip.position'].nasil as string[];
    expect(olcu(tr[0])).toEqual(['2a6e66bb7361', 388, 418]);
    expect(tr[0].startsWith('Bedel: 1x kaldıraç başına 1 gold')).toBe(true);
    expect(olcu(en[0])).toEqual(['18571e9507e0', 451, 451]);
    expect(oku('src/content/sk/info-tr-onay.json').muhur.tr['manip:manip.position.nasil[0]']).toBe('2a6e66bb7361');
    const m3 = oku('src/content/sk/i18n/tr/m3.json');
    expect(olcu(m3['piyasa.canta.maliyet'])).toEqual(['5b797f30f285', 7, 8]);
    expect(olcu(m3['piyasa.pozisyon.bedel'])).toEqual(['09280fb3d741', 5, 5]);
  });
});
