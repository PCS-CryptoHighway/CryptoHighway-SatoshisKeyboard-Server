/**
 * SK TR ONAY 216 · 4c S-P04-SURE P04 süre satırları + ⓘ zaman birimi (2026-11-02; KARAR 81 c — yazan onaylamaz)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Kaynak: `DENETIM-TR-ONAY-216-2026-11-02.md` — A: iki `train:` anahtarı ONAY, bayt aynen · B: ⓘ `train.icerik.tr.json`
 * üç `nasil` satırı DÜZELT (KARAR 58 d · KARAR 57: aynı dosyanın onaylı «15 dakikalık» sözü; P04 aralığı 5 dakika).
 * (215 numarası 549'un zaman birimlerinin.)
 *
 *   A1 TR + EN onaylı baytta (sha256[:12]); i18n onaysız defterinde değil
 *   B1 ⓘ üç satır denetimin baytında; ⓘ TR'de «15m» / «5m» birim kısaltması kalmadı (nesir, KARAR 58 d); defterde değil
 */
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';

import { SOZ_374_I18N_ONAYSIZ, SOZ_374_INFO_ONAYSIZ } from './soz-374.defter';

const SK = path.resolve(__dirname, '../../src/content/sk');
const oku = (...p: string[]) => JSON.parse(fs.readFileSync(path.join(SK, ...p), 'utf8'));
const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
const EN: Record<string, string> = oku('i18n/en/train.json');
const TR: Record<string, string> = oku('i18n/tr/train.json');

const ONAY_216: Record<string, string> = { 'p04.sure.hatirlat': 'e51c924a49c2', 'p04.sure.kapandi': '07cad3bdfb96' };
const ONAY_216_EN: Record<string, string> = { 'p04.sure.hatirlat': '0e08c0a822c9', 'p04.sure.kapandi': '93418fac5ca3' };

describe('SK TR Onay 216 · P04 süre satırları + ⓘ zaman birimi', () => {
  it('A1 TR + EN onaylı baytta; onaysız defterlerde değil', () => {
    expect(Object.fromEntries(Object.keys(ONAY_216).map((k) => [k, sha(TR[k] ?? '')]))).toEqual(ONAY_216);
    expect(Object.fromEntries(Object.keys(ONAY_216_EN).map((k) => [k, sha(EN[k] ?? '')]))).toEqual(ONAY_216_EN);
    const defter: string[] = oku('index.json').i18n.onaysiz.tr;
    for (const k of Object.keys(ONAY_216)) {
      expect(defter).not.toContain(`train:${k}`);
      expect(SOZ_374_I18N_ONAYSIZ).not.toContain(`train:${k}`);
    }
  });
  it('B1 ⓘ p02.nasil[0] · [4] · p04.nasil[0] denetimin baytında; birim kısaltması kalmadı; ⓘ defterinde değil', () => {
    const s = oku('info-tr/train.icerik.tr.json').sayfalar as Record<string, { nasil: string[] }>;
    expect([s['train.ders.p02']!.nasil[0], s['train.ders.p02']!.nasil[4], s['train.ders.p04']!.nasil[0]]).toEqual([
      'BTCUSDT 15 dakikalık mumlar. Son 20 mumun tepesinin üstünde kapanış long sinyalidir; dibinin altında short.',
      "Sinyaller 7/24 gelir, bir sonraki 15 dakikalık mumun kapanışına dek seni bekler. Yüzdeni seç, Aç'a dokun: canlı fiyattan girersin; sinyalden girişe süren kaydedilir.",
      'Canlı BTCUSDT 5 dakikalık grafiğinde sürükleyerek bölge çiz. Aynı anda en çok 3 açık.', // Onay 218 #8: «işaretle» → «çiz»
    ]);
    const tumu = JSON.stringify(s);
    expect(tumu.match(/\b(15|5)m\b/g) ?? []).toEqual([]);
    const defter: string[] = oku('info-tr-onay.json').onaysiz.tr;
    for (const y of ['train:train.ders.p02.nasil[0]', 'train:train.ders.p02.nasil[4]', 'train:train.ders.p04.nasil[0]']) {
      expect(defter).not.toContain(y);
      expect(SOZ_374_INFO_ONAYSIZ).not.toContain(y);
    }
  });
});
