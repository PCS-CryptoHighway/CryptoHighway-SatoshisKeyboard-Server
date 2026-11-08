/**
 * X77 · Train ders ⓘ sayfaları P16–P18 (2026-11-09, orkestra)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Neden: `info/train.icerik.json` X32 ile P15'te durmuştu; P16–P18 ekranda var, ⓘ yok (eksiltme yasak). Sayfalar her pilotun
 * 6. karedeki ⓘ sheet'inden EN + TR programla okundu (P16 / P18 `tpl-sheet`, P17 `sheetHTML()`, `${K}` = 6); biçim X32 ile aynı.
 * Tek ayrılan satır P18 nasil[4]: kart pencere kapanıp kaydı gelince açılır (p18.json nasilCalisir, pilot yan paneli :266; X32 P10 emsali).
 *
 *   B2 şekil: TR alanları = EN − {zincir, kararRef}; sayılar eşit; prototip rolü; kararRef pilotu adlandırır; zincir off-chain
 *   B3 Onay 261 mührü (`DENETIM-TR-ONAY-261.md`, başka göz, 30/30): 30 alanın TR + EN sha256[:12]'si (`JSON.stringify(sıralı [yol, değer])`);
 *      defterler boş, 30 alanın hiçbiri `onaysiz.tr`de değil, soz-374 aynası eşit. Bayt değişirse yeni Onay gerekir.
 *   B4 P18 nasil[4]: ürün gerçeği, eski «pencere kapandıktan sonra 60 saniye» yok
 */
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';

import { SOZ_374_INFO_ONAYSIZ } from './soz-374.defter';

const SK = path.resolve(__dirname, '../../src/content/sk');
const oku = (...p: string[]) => JSON.parse(fs.readFileSync(path.join(SK, ...p), 'utf8'));
type Sayfa = { baslik: string; zincir?: string; nedir: string; nasil: string[]; prototip: string; dengeler?: string[]; kararRef?: string };
const EN: Record<string, Sayfa> = oku('info/train.icerik.json').sayfalar;
const TR: Record<string, Sayfa> = oku('info-tr/train.icerik.tr.json').sayfalar;
const YENI = ['p16', 'p17', 'p18'];
const alanlar = (s: Sayfa) => [s.baslik, s.nedir, ...s.nasil, ...(s.dengeler ?? [])];

describe('X77 · Train ders ⓘ sayfaları P16–P18', () => {
  it('B2 şekil, prototip rolü, kararRef, zincir', () => {
    for (const p of YENI) {
      const e = EN[`train.ders.${p}`]!;
      const t = TR[`train.ders.${p}`]!;
      expect([p, Object.keys(t).sort()]).toEqual([p, Object.keys(e).filter((k) => k !== 'zincir' && k !== 'kararRef').sort()]);
      expect([p, t.nasil.length]).toEqual([p, e.nasil.length]);
      expect([p, (t.dengeler ?? []).length]).toEqual([p, (e.dengeler ?? []).length]);
      expect(e.zincir).toBe('off-chain');
      expect(e.kararRef).toMatch(new RegExp(`^Pilot ${p.toUpperCase()} · [TYA]\\d{3} ⓘ sheet \\(icerik/pilotlar/${p.toUpperCase()}-[A-Z]\\d{3}-[a-z-]+\\.html `));
      expect(e.prototip).toMatch(/(^|\. )Education · VIRTUAL \$ · not investment advice\.$/);
      expect(t.prototip).toMatch(/(^|\. )Eğitim · SANAL \$ · yatırım tavsiyesi değil\.$/);
      for (const s of [e, t]) for (const v of [...alanlar(s), s.prototip]) expect(v.trim()).toBe(v);
    }
  });

  it('B3 Onay 261 mührü: 30 alanın TR + EN baytı, defterler boş', () => {
    const yollar = (S: Record<string, Sayfa>) => {
      const out: [string, string][] = [];
      for (const p of YENI) {
        const s = S[`train.ders.${p}`]!;
        for (const a of ['baslik', 'nedir', 'prototip'] as const) out.push([`train.ders.${p}.${a}`, s[a]]);
        s.nasil.forEach((v, i) => out.push([`train.ders.${p}.nasil[${i}]`, v]));
        (s.dengeler ?? []).forEach((v, i) => out.push([`train.ders.${p}.dengeler[${i}]`, v]));
      }
      return out.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    };
    const muhur = (S: Record<string, Sayfa>) => createHash('sha256').update(JSON.stringify(yollar(S)), 'utf8').digest('hex').slice(0, 12);
    expect(yollar(TR)).toHaveLength(30);
    expect([muhur(TR), muhur(EN)]).toEqual(['c65ccc2dc211', '46baeb812c47']);
    const defter: string[] = oku('info-tr-onay.json').onaysiz.tr;
    for (const [y] of yollar(TR)) expect(defter).not.toContain(`train:${y}`);
    expect(defter).toEqual([]);
    expect(SOZ_374_INFO_ONAYSIZ).toEqual([]);
  });

  it('B4 P18 nasil[4] ürün gerçeği', () => {
    expect(EN['train.ders.p18']!.nasil[4]).toContain('once the window has closed and its record is in');
    expect(TR['train.ders.p18']!.nasil[4]).toContain('pencere kapanıp kaydı gelince 60 saniye');
  });
});
