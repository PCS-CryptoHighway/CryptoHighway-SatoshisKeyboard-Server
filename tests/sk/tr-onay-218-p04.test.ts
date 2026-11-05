/**
 * SK TR ONAY 218 · S-P04k — P04 «bölge çiz» tek söz (KARAR 57) + ders kartı birimi (2026-11-05; KARAR 81 c)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Kaynak: `DENETIM-TR-ONAY-218-2026-11-05.md` — A: 8 bayt (552 önerisi `ONAY-218-ADAYI-P04-BOLGE-SOZU-2026-11-05.md`;
 * #1–#5 · #7 · #8 ONAY, #6 DÜZELT «bölge olarak çizilir») · B: `train:kart.bolge` EN one/other + TR one = other ONAY.
 *
 *   A1 `p04.json` `nasilCalisir` [7] · [9] · [12] ve ⓘ `train.ders.p04` nedir · nasil[0] onaylı baytta (EN + TR)
 *   A2 nöbet: P04 yüzeylerinde (katalog `p04.*` · `p04.json` metni · ⓘ `train.ders.p04`) EN `\bmark` 0, TR `işaret` 0;
 *      ⓘ p04 nedir TR'de «alan olarak» 0 (EN zone = TR bölge)
 *   B1 `kart.bolge` TR + EN onaylı baytta (sha256[:12]); çoğul `p2`; TR one = other; onaysız defterde değil
 */
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';

import { SOZ_374_I18N_ONAYSIZ } from './soz-374.defter';

const SK = path.resolve(__dirname, '../../src/content/sk');
const oku = (...p: string[]) => JSON.parse(fs.readFileSync(path.join(SK, ...p), 'utf8'));
const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
const EN: Record<string, string> = oku('i18n/en/train.json');
const TR: Record<string, string> = oku('i18n/tr/train.json');
const P04 = oku('train/dersler/p04.json').metin;
const INFO_EN = oku('info/train.icerik.json').sayfalar['train.ders.p04'];
const INFO_TR = oku('info-tr/train.icerik.tr.json').sayfalar['train.ders.p04'];

const ONAY_218: Record<string, string> = { 'kart.bolge_one': '679e773efee2', 'kart.bolge_other': '679e773efee2' };
const ONAY_218_EN: Record<string, string> = { 'kart.bolge_one': '9a0f6e2dd1ff', 'kart.bolge_other': 'a076d281226b' };

/** Bir değerin bütün dizeleri (iç içe). */
const dizeler = (v: unknown): string[] => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(dizeler) : v && typeof v === 'object' ? Object.values(v).flatMap(dizeler) : []);

describe('SK TR Onay 218 · P04 bölge sözü + kart birimi', () => {
  it('A1 p04.json nasilCalisir [7] · [9] · [12] ve ⓘ nedir · nasil[0] onaylı baytta', () => {
    const n = (d: 'en' | 'tr', i: number) => P04[d].nasilCalisir[i];
    expect([n('en', 7), n('en', 9), n('en', 12)]).toEqual(['So you draw zones, not lines.', 'Drag on the chart to draw a zone.', 'Height: 0.1 to 2 ATR. A tap draws 0.25 ATR.']);
    expect([n('tr', 7), n('tr', 9), n('tr', 12)]).toEqual(['Bu yüzden çizgi değil, bölge çizilir.', 'Bölge çizmek için grafikte sürükle.', 'Boy: 0,1–2 ATR. Tek dokunuş 0,25 ATR çizer.']);
    expect(INFO_EN.nedir).toMatch(/They are drawn as zones, not lines, because price rarely turns at the exact same number\.$/);
    expect(INFO_TR.nedir).toMatch(/Fiyat nadiren aynı rakamdan döndüğü için bunlar çizgi değil, bölge olarak çizilir\.$/);
    expect([INFO_EN.nasil[0], INFO_TR.nasil[0]]).toEqual([
      'Drag on the live BTCUSDT 5m chart to draw a zone. Up to 3 open at once.',
      'Canlı BTCUSDT 5 dakikalık grafiğinde sürükleyerek bölge çiz. Aynı anda en çok 3 açık.',
    ]);
  });
  it('A2 nöbet: P04 yüzeylerinde EN mark 0 · TR işaret 0 · ⓘ nedir TR «alan olarak» 0', () => {
    const en = [...Object.entries(EN).filter(([k]) => k.startsWith('p04.')).map(([, v]) => v), ...dizeler(P04.en), ...dizeler(INFO_EN)];
    const tr = [...Object.entries(TR).filter(([k]) => k.startsWith('p04.')).map(([, v]) => v), ...dizeler(P04.tr), ...dizeler(INFO_TR)];
    expect(en.length).toBeGreaterThan(40); // vakum: yüzeyler gerçekten okundu
    expect(en.filter((s) => /\bmark/i.test(s))).toEqual([]);
    expect(tr.filter((s) => /işaret/i.test(s))).toEqual([]);
    expect(INFO_TR.nedir).not.toMatch(/alan olarak/);
  });
  it('B1 kart.bolge TR + EN onaylı baytta; çoğul p2; TR one = other; onaysız defterde değil', () => {
    expect(Object.fromEntries(Object.keys(ONAY_218).map((k) => [k, sha(TR[k] ?? '')]))).toEqual(ONAY_218);
    expect(Object.fromEntries(Object.keys(ONAY_218_EN).map((k) => [k, sha(EN[k] ?? '')]))).toEqual(ONAY_218_EN);
    expect([EN['kart.bolge_one'], EN['kart.bolge_other'], TR['kart.bolge_one']]).toEqual(['{{p1}} CANDLES · MAX {{p2}} ZONE', '{{p1}} CANDLES · MAX {{p2}} ZONES', '{{p1}} MUM · EN ÇOK {{p2}} BÖLGE']);
    expect(TR['kart.bolge_one']).toBe(TR['kart.bolge_other']);
    const m = oku('index.json').i18n;
    expect(m.cogul['train:kart.bolge']).toBe('p2');
    for (const k of Object.keys(ONAY_218)) {
      expect(m.onaysiz.tr).not.toContain(`train:${k}`);
      expect(SOZ_374_I18N_ONAYSIZ).not.toContain(`train:${k}`);
    }
  });
});
