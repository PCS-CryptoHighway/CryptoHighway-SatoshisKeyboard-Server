/**
 * Blok 436-S · DERSLER KARAR 131 — bedel harcanır, malzeme tüketilir (Server dilimi, 2026-10-23)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * `DENETIM-SOZ-HARCANAN-2026-10-23.md` §L L-2a · L-2b · L-3 · L-6. Reforge'da ve Sefer'de bedel olarak giden eşya
 * TR «harcanır» / EN «spent»; Quantum Reforge'da yakılan malzeme TR «tüketilir» / EN «used up». İkisi bir cümlede
 * geçerse iki fiil ayrı yazılır. Oyuncu metninde «consumed / consumable / Consumables» ve «tükenir» 0.
 * L-8 (`tuketilirRetEn`) 410c'de → BEKLER_410c. Kod adları değişmez.
 *
 *   T1 altı alanın baytı = 436 yazanın baytı (sha256[:12])
 *   T2 kural taraması: ⓘ EN/TR + SK i18n + `KAYIP_BEYANI` + `SEFER_METINLERI` — malzeme cümlesi «harcan» / «spent»
 *      taşıyorsa «tüketil» / «used up» da taşır; «consum» ve «tükenir» 0 (vakum: tarayıcı > 1000 dize görüyor)
 *   T3 onay 100 (7/7 ONAY): üç onaysız defter boş; onaylı defter «onay 100 · sha» canlı bayta ve TR ⓘ mührüne eşit
 */
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { KAYIP_BEYANI } from '../../src/features/sk-forge/engel.rules';
import { SEFER_METINLERI } from '../../src/features/sefer/sefer.icerik';
import { SOZ_436_ONAYLI, SOZ_436_ONAYSIZ } from './soz-436.defter';
import { SOZ_374_INFO_ONAYSIZ } from './soz-374.defter';
import { SOZ_466_ONAYSIZ } from './soz-466.defter';

const KOK = path.resolve(__dirname, '../..');
const SK = path.join(KOK, 'src/content/sk');
const sha12 = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 12);
const oku = (p: string) => JSON.parse(fs.readFileSync(path.join(SK, p), 'utf8'));

// Blok 466 (KARAR 133 a — KARAR 131 d tersine): «maliyetler» → «bedeller». Onay 100'ün okuduğu TR baytı tarihçe; bugünkü
// bayt `soz-466.test.ts` B1'de, satırlar 466 onaysız defterlerinde (yeni onay okuması çıkarır).
const TR_F_100 = 'Başarısızlıkta eşya asla yanmaz. Yalnız malzemeler tüketilir, maliyetler harcanır.';
const TR_F = 'Başarısızlıkta eşya asla yanmaz. Yalnız malzemeler tüketilir, bedeller harcanır.';
const SONRA_466 = new Set([
  'info-tr/forge.icerik.tr.json › forge.recipe.nasil[1]',
  'info-tr/forge.icerik.tr.json › forge.chance.nasil[3]',
  'sk-forge/engel.rules.ts › KAYIP_BEYANI.tr',
]);
const EN_F = 'On failure the item never burns. Only the materials are used up and the costs spent.';
const TR_CH = 'Başarısız denemede klavye seviyesini korur; harcanan gold ve sanal $ ile tüketilen malzeme gider.';
const EN_CH = "A miss keeps the Keyboard's level; the gold and virtual $ spent and the materials used up are gone.";

function* dizeler(o: unknown): Generator<string> {
  if (typeof o === 'string') yield o;
  else if (Array.isArray(o)) for (const v of o) yield* dizeler(v);
  else if (o && typeof o === 'object') for (const v of Object.values(o)) yield* dizeler(v);
}
const jsonlar = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? jsonlar(path.join(dir, e.name)) : e.name.endsWith('.json') ? [path.join(dir, e.name)] : []);

describe('Blok 436-S · KARAR 131 — bedel harcanır, malzeme tüketilir', () => {
  it('T1 altı alanın baytı', () => {
    const ftr = oku('info-tr/forge.icerik.tr.json').sayfalar;
    const fen = oku('info/forge.icerik.json').sayfalar;
    const ctr = oku('info-tr/ch.icerik.tr.json').sayfalar;
    const cen = oku('info/ch.icerik.json').sayfalar;
    expect([ftr['forge.recipe'].nasil[1], ftr['forge.chance'].nasil[3]]).toEqual([TR_F, TR_F]);
    expect([fen['forge.recipe'].nasil[1], fen['forge.chance'].nasil[3]]).toEqual([EN_F, EN_F]);
    expect(ctr['ch.pro.edge'].nasil[3]).toBe(TR_CH);
    expect(cen['ch.pro.edge'].nasil[3]).toBe(EN_CH);
    expect(sha12(KAYIP_BEYANI.tr)).toBe('9e60021b6d83'); // 466; onay 100 baytı 6b5fe845b145
    expect(sha12(KAYIP_BEYANI.en)).toBe('0dba066155dd');
    expect([sha12(TR_F), sha12(EN_F), sha12(TR_CH), sha12(EN_CH)])
      .toEqual(['e22af2891266', 'f764512977f6', 'f82e9df3bf02', '8ab15f1f1dae']);
    expect(sha12(TR_F_100)).toBe('3175fd5e3062');
  });

  it('T2 iki fiil kuralı + «consum» / «tükenir» 0', () => {
    const tum: string[] = [];
    for (const d of ['info', 'info-tr', 'i18n']) for (const f of jsonlar(path.join(SK, d)))
      tum.push(...dizeler(JSON.parse(fs.readFileSync(f, 'utf8'))));
    tum.push(...dizeler(KAYIP_BEYANI), ...dizeler(SEFER_METINLERI));
    expect(tum.length).toBeGreaterThan(1000);
    const isabet: string[] = [];
    for (const s of tum) for (const c of s.split(/(?<=[.;!?])\s+/)) {
      if (/consum/i.test(c) || /tükenir/i.test(c)) isabet.push(c);
      if (/malzeme/i.test(c) && /harcan/i.test(c) && !/tüketil/i.test(c)) isabet.push(c);
      if (/material/i.test(c) && /\bspent\b/i.test(c) && !/used up/i.test(c)) isabet.push(c);
    }
    expect(isabet).toEqual([]);
  });

  it('T3 onay 100: onaysız defterler boş, onaylı defter canlı bayta çivili', () => {
    const tr = ['forge:forge.recipe.nasil[1]', 'forge:forge.chance.nasil[3]', 'ch:ch.pro.edge.nasil[3]'];
    const d = oku('info-tr-onay.json');
    // 466: iki forge alanı yeniden yazıldı → onaysız; ch alanı onaylı kalır.
    for (const y of tr) {
      const yeniden = y.startsWith('forge:');
      expect(d.onaysiz.tr.includes(y)).toBe(yeniden);
      expect(SOZ_374_INFO_ONAYSIZ.includes(y)).toBe(yeniden);
    }
    expect(SOZ_436_ONAYSIZ).toEqual([]);
    const ftr = oku('info-tr/forge.icerik.tr.json').sayfalar;
    const fen = oku('info/forge.icerik.json').sayfalar;
    const canli = [
      sha12(ftr['forge.recipe'].nasil[1]), sha12(ftr['forge.chance'].nasil[3]),
      sha12(oku('info-tr/ch.icerik.tr.json').sayfalar['ch.pro.edge'].nasil[3]),
      sha12(fen['forge.recipe'].nasil[1]), sha12(oku('info/ch.icerik.json').sayfalar['ch.pro.edge'].nasil[3]),
      sha12(KAYIP_BEYANI.en), sha12(KAYIP_BEYANI.tr),
    ];
    // Onaylı defter tarihçedir: 466'nın yeniden yazdığı üç satır onay 100 baytını taşır, canlı bayt 466 onaysız defterinde.
    const onayli = SOZ_436_ONAYLI.map((x, i) => (SONRA_466.has(x.yer) ? null : [x.sha, canli[i]]));
    for (const c of onayli) if (c) expect(c[0]).toBe(c[1]);
    expect(SOZ_436_ONAYLI.filter((x) => SONRA_466.has(x.yer)).map((x) => x.sha))
      .toEqual(['3175fd5e3062', '3175fd5e3062', '6b5fe845b145']);
    expect(SOZ_466_ONAYSIZ.map((x) => x.sha)).toContain(sha12(KAYIP_BEYANI.tr));
    expect(SOZ_436_ONAYLI.every((x) => x.onay === 'onay 100')).toBe(true);
    expect(sha12(ftr['forge.recipe'].nasil[1])).toBe(d.muhur.tr['forge:forge.recipe.nasil[1]']);
    expect(SOZ_436_ONAYLI[2].sha).toBe(d.muhur.tr['ch:ch.pro.edge.nasil[3]']);
  });
});
