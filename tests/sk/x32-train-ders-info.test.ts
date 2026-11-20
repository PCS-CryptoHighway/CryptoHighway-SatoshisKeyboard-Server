/**
 * X32 · Train ders ⓘ sayfaları P01–P15 (2026-11-07, orkestra)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Neden: `info/train.icerik.json`da yalnız P01–P08 ders ⓘ sayfası vardı. P09–P15 sayfaları her pilotun
 * 6. karedeki ⓘ sheet'inden (`icerik/pilotlar/P09…P15-*.html`, data-en/data-tr ya da sheetHTML()) EN + TR
 * pilot baytıyla eklendi; biçim P01–P08 ile aynı (P06 emsali: ilk açıklama paragrafları `nedir`, «söz vermez /
 * yalnızca tahmin» satırları `dengeler`, «Education …» satırı `prototip`, sonu nokta). Ders içeriği değişmedi
 * (KARAR 10). Pilot baytı tarayıcıda işlenmiş sheet'ten okundu (şablon `${WIN}` gibi sabitler çözülmüş).
 *
 *   B1 P01–P15 her dersin ⓘ sayfası EN + TR'de; TR alanları = EN − {zincir, kararRef}; nasil / dengeler sayısı eşit
 *   B2 prototip rolü: EN «… Education · VIRTUAL $ · not investment advice.» · TR «… Eğitim · SANAL $ · yatırım tavsiyesi değil.»
 *   B3 kararRef pilot dosyasını adlandırır (`icerik/pilotlar/P<nn>-…html`); zincir off-chain
 *   B4 Onay 237 mührü (`DENETIM-TR-ONAY-237.md`, başka göz: 80/81 aynen, `p13.nasil[3]` okuyucunun çiftiyle — KARAR 150
 *      taban tur bitene dek etkin): 81 alanın TR + EN sha256[:12]'si (`JSON.stringify(sıralı [yol, değer])`); defterler
 *      boş, 81 alanın hiçbiri `onaysiz.tr`de değil, soz-374 aynası eşit. Bayt değişirse yeni Onay gerekir.
 *   B5 P13'ün Server ders JSON'u henüz yok: ⓘ sayfası var, `sk-train-k` N sayı eşliği P13 hariç (ders gelince eklenir)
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

const DERS = Array.from({ length: 15 }, (_, i) => `p${String(i + 1).padStart(2, '0')}`);
const YENI = DERS.slice(8);

describe('X32 · Train ders ⓘ sayfaları P01–P15', () => {
  it('B1 her ders EN + TR, TR alanları = EN − {zincir, kararRef}, sayılar eşit', () => {
    for (const p of DERS) {
      const e = EN[`train.ders.${p}`];
      const t = TR[`train.ders.${p}`];
      expect([p, !!e, !!t]).toEqual([p, true, true]);
      expect([p, Object.keys(t!).sort()]).toEqual([p, Object.keys(e!).filter((k) => k !== 'zincir' && k !== 'kararRef').sort()]);
      expect([p, t!.nasil.length]).toEqual([p, e!.nasil.length]);
      expect([p, (t!.dengeler ?? []).length]).toEqual([p, (e!.dengeler ?? []).length]);
      for (const s of [e!, t!]) {
        expect(s.nasil.length).toBeGreaterThan(0);
        for (const v of [s.baslik, s.nedir, s.prototip, ...s.nasil, ...(s.dengeler ?? [])]) expect(v.trim()).toBe(v);
      }
    }
  });

  it('B2 prototip rolü P01–P08 ile aynı', () => {
    for (const p of DERS) {
      expect([p, EN[`train.ders.${p}`]!.prototip]).toEqual([p, expect.stringMatching(/(^|\. )Education · VIRTUAL \$ · not investment advice\.$/)]);
      expect([p, TR[`train.ders.${p}`]!.prototip]).toEqual([p, expect.stringMatching(/(^|\. )Eğitim · SANAL \$ · yatırım tavsiyesi değil\.$/)]);
    }
  });

  it('B3 kararRef pilot dosyasını adlandırır, zincir off-chain', () => {
    for (const p of YENI) {
      const e = EN[`train.ders.${p}`]!;
      expect(e.zincir).toBe('off-chain');
      expect(e.kararRef).toMatch(new RegExp(`^Pilot ${p.toUpperCase()} · [TYA]\\d{3} ⓘ sheet \\(icerik/pilotlar/${p.toUpperCase()}-[A-Z]\\d{3}-[a-z-]+\\.html `));
    }
  });

  it('B4 Onay 237 mührü: 81 alanın TR + EN baytı, defterler boş', () => {
    const alanlar = (S: Record<string, Sayfa>) => {
      const out: [string, string][] = [];
      for (const p of YENI) {
        const s = S[`train.ders.${p}`]!;
        for (const a of ['baslik', 'nedir', 'prototip'] as const) out.push([`train.ders.${p}.${a}`, s[a]]);
        s.nasil.forEach((v, i) => out.push([`train.ders.${p}.nasil[${i}]`, v]));
        (s.dengeler ?? []).forEach((v, i) => out.push([`train.ders.${p}.dengeler[${i}]`, v]));
      }
      return out.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    };
    const muhur = (S: Record<string, Sayfa>) => createHash('sha256').update(JSON.stringify(alanlar(S)), 'utf8').digest('hex').slice(0, 12);
    expect(alanlar(TR)).toHaveLength(81);
    // #418: p06.nasil[4] + p14.nasil[5] «Geçmiş tarih oynatılmaz / No past-date replays» düştü (KARAR 134 i; bağımsız TR okur ONAY).
    expect([muhur(TR), muhur(EN)]).toEqual(['d1b10c8e7e4f', 'e97c832e1b6f']);
    expect(TR['train.ders.p13']!.nasil[3]).toBe('GİRİŞTEN SONRA seçildiyse tur stop olmadan açılır. Sonradan koyabilirsin: o anki canlı fiyatın 1 ATR altına. Net kayıp seçilen riskin 3 katına ulaşınca bir taban turu kapatır; taban, stop konsa da tur bitene dek etkindir.');
    expect(EN['train.ders.p10']!.nasil[0]).toContain('second coin ETH, SOL, JUP or PAXG (a token backed by bullion).');
    const defter: string[] = oku('info-tr-onay.json').onaysiz.tr;
    for (const [y] of alanlar(TR)) expect(defter).not.toContain(`train:${y}`);
    expect([...SOZ_374_INFO_ONAYSIZ].sort()).toEqual([...defter].sort());
  });

  it('B5 P13 ders JSON\'u yok; ⓘ sayfası var', () => {
    expect(fs.existsSync(path.join(SK, 'train/dersler/p13.json'))).toBe(false);
    expect(EN['train.ders.p13']!.baslik).toBe('Process or outcome');
    expect(TR['train.ders.p13']!.baslik).toBe('Süreç mi sonuç mu');
  });
});
