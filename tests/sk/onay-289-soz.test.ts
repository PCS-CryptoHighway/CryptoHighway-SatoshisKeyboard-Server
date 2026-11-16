/**
 * Onay 289 · Server içerik baytları (2026-11-16)
 *
 * `DENETIM-TR-ONAY-289.md` «Kesin baytlar» birebir uygulanırsa onaylıdır; bu süit
 * Server evindeki baytları sha256[:12] + karakter / UTF-8 bayt sayısıyla çiviler.
 *   (1c) harita ipuçları `harita.a11y.opens.{TERMINAL,STORE}` — ipucu CARAVAN sayfasını açar, TR adı
 *        «Caravan» (KARAR 165) kesmeyle ek alır; EN değişmez (NOT-3). iOS `Harita.strings` aynı baytı
 *        taşımalı: `tests/icerik/envanter-haritasi-nobet.test.ts` YASA-13 iki depoyu birebir bağlar.
 */
import { createHash } from 'crypto';
import { ISKELET } from '../../src/content/envanter-haritasi/envanter-haritasi.icerik';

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
});
