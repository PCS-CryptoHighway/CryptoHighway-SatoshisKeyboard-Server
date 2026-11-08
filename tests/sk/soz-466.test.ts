/**
 * Blok 466 · DERSLER KARAR 133 S1 (bedel / maliyet) + KARAR 134 S1 (ⓘ: LSA · kademe · yuva düğmeleri) — Server söz dilimi
 * ══════════════════════════════════════════════════════════════════════════
 *
 * `KARAR-NOTU-BEDEL-YAK-2026-10-24.md` §L sıra 2 (`DENETIM-SOZ-BEDEL-YAK` L-1 · L-2 · L-3 · L-4) ve
 * `KARAR-NOTU-134-KUYRUK-KARARLARI-2026-10-24.md` §L sıra 1 (M7 · M8 · M13). S0 (ıska `message` boş) davranışla
 * `tests/refinement/refinement.test.ts` ıska testinde çivili.
 *
 *   B1 KARAR 133 (a): oyuncunun işlem için ödediği fiyat TR «bedel» — Server'daki altı satırın baytı; EN değişmez
 *   B2 KARAR 133 kural: TR'de aynı cümlede «maliyet» ile reforge / malzeme / feda / scroll 0 (ⓘ + i18n + `KAYIP_BEYANI`;
 *      ticaret maliyeti «maliyet» kalır — vakum: tarayıcı «maliyet» geçen ≥ 20 cümle görüyor)
 *   L1 KARAR 134 (d): ⓘ `lfa.focus.nedir` başında «LSA:» bağı (TR mevcut cümlenin önüne; KARAR 121: «coin için» kalır)
 *   L2 KARAR 134 (e): `overlay.purchase` satın alınan basamak kademe / tier; «rütbe» / "rank" 0
 *   L3 KARAR 134 (j): ortak ⓘ telefona doğru olanı söyler — 1/2/3 tuş cümlesi 0, yuva düğmeleri
 *   D1 defter: yazan TR ⓘ alanlarını onaysız bıraktı (KARAR 81 c); onay 116 16/16 ONAY → onaysız defterler boş,
 *      EN + `KAYIP_BEYANI.tr` `SOZ_466_ONAYLI`de «onay 116» ile canlı bayta eşit, TR alanların mührü canlı bayta eşit
 * Saf test: veritabanı, Redis ve ağ yok.
 */
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { KAYIP_BEYANI } from '../../src/features/sk-forge/engel.rules';
import { SOZ_374_INFO_ONAYSIZ } from './soz-374.defter';
import { SOZ_466_ONAYLI, SOZ_466_ONAYSIZ } from './soz-466.defter';

const KOK = path.resolve(__dirname, '../..');
const SK = path.join(KOK, 'src/content/sk');
const sha12 = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 12);
const oku = (p: string) => JSON.parse(fs.readFileSync(path.join(SK, p), 'utf8'));
const tr = (k: string) => oku(`info-tr/${k}.icerik.tr.json`).sayfalar;
const en = (k: string) => oku(`info/${k}.icerik.json`).sayfalar;

const TR_F = 'Başarısızlıkta eşya asla yanmaz. Yalnız malzemeler tüketilir, bedeller harcanır.';
const EN_F = 'On failure the item never burns. Only the materials are used up and the costs spent.';

/** Blok 466'nın yazdığı TR ⓘ alanları (`katalog:anahtar.alan[indeks]`). */
export const TR_466 = [
  'bar:bar.trial.nasil[2]',
  'craft:craft.trial.nasil[0]',
  'forge:forge.chance.nasil[3]',
  'forge:forge.recipe.nasil[1]',
  'lfa:lfa.focus.nedir',
  'lfa:lfa.plus.nasil[1]',
  'lfa:lfa.powers.prototip',
  'lfa:lfa.reflex.nasil[4]',
  'overlay:overlay.purchase.nasil[0]',
  'overlay:overlay.purchase.nedir',
];

function* dizeler(o: unknown): Generator<string> {
  if (typeof o === 'string') yield o;
  else if (Array.isArray(o)) for (const v of o) yield* dizeler(v);
  else if (o && typeof o === 'object') for (const v of Object.values(o)) yield* dizeler(v);
}
const jsonlar = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? jsonlar(path.join(dir, e.name)) : e.name.endsWith('.json') ? [path.join(dir, e.name)] : []);
const cumleler = (dirs: string[]): string[] =>
  dirs.flatMap((d) => jsonlar(path.join(SK, d)))
    .flatMap((f) => [...dizeler(JSON.parse(fs.readFileSync(f, 'utf8')))])
    .flatMap((s) => s.split(/(?<=[.;!?])\s+/));

describe('Blok 466 · KARAR 133 S1 + KARAR 134 S1 (Server söz)', () => {
  it('B1 bedel: altı Server satırının baytı, EN aynı', () => {
    expect([tr('forge')['forge.recipe'].nasil[1], tr('forge')['forge.chance'].nasil[3]]).toEqual([TR_F, TR_F]);
    expect([en('forge')['forge.recipe'].nasil[1], en('forge')['forge.chance'].nasil[3]]).toEqual([EN_F, EN_F]);
    expect(KAYIP_BEYANI.tr).toBe('Başarısızlıkta eşya asla yanmaz. Malzemeler tüketilir, bedeller harcanır.');
    expect(sha12(KAYIP_BEYANI.en)).toBe('0dba066155dd'); // onay 100'ün EN baytı, değişmedi
    expect(tr('bar')['bar.trial'].nasil[2]).toBe("Ranked'in KEYS kulvarlarına sayılmazlar, çünkü sybil savunması Reforge bedelidir."); // X73 ek: ad büyük (KARAR 121 c, Onay 254 #7 «Reforge bedeli»)
    expect(tr('craft')['craft.trial'].nasil[0]).toBe('Sybil savunması Reforge bedelidir: yeni bir hesap Standard klavyeyle en çok 2x açar.'); // X73 ek
    expect(tr('lfa')['lfa.plus'].nasil[1]).toBe("Bedel: 15 gold, ulaşılan her seviye için 1,5 kat: +0'da 15, +1'de 23, +9'da 577 (oyun içi).");
  });

  it('B2 kural: TR cümlede «maliyet» + reforge / malzeme / feda / scroll 0; ticaret maliyeti kalır', () => {
    const tum = [...cumleler(['info-tr', 'i18n/tr']), ...KAYIP_BEYANI.tr.split(/(?<=[.;!?])\s+/)];
    const maliyetli = tum.filter((c) => /maliyet/i.test(c));
    expect(maliyetli.length).toBeGreaterThanOrEqual(20);
    expect(maliyetli.filter((c) => /reforge|malzeme|feda|scroll/i.test(c))).toEqual([]);
    expect(tr('terminal')['terminal.costs'].baslik).toBe('Maliyetler'); // T rolü dokunulmaz
  });

  it('L1 LSA bağı: ⓘ odak seansı kısa adı bir kez söyler', () => {
    expect(en('lfa')['lfa.focus'].nedir).toBe('LSA: a timed session locked onto one coin.');
    expect(tr('lfa')['lfa.focus'].nedir).toBe('LSA: tek bir coin için kilitli süreli seans.');
    expect(en('lfa')['lfa.focus'].baslik).toBe('Focus session');
    expect(tr('lfa')['lfa.focus'].baslik).toBe('Odak seansı');
  });

  it('L2 satın alınan basamak kademe / tier', () => {
    const e = en('overlay')['overlay.purchase'];
    const t = tr('overlay')['overlay.purchase'];
    expect(e.nedir).toBe('After a purchase: the ascension for the tier you bought into.');
    expect(e.nasil[0]).toBe('Four tiers: Basic, Premium, Ultimate and Founder; Ultimate and Founder get the stronger version.');
    expect(t.nedir).toBe('Satın almadan sonra: girdiğin kademenin yükseliş anı.');
    expect(t.nasil[0]).toBe('Dört kademe: Basic, Premium, Ultimate ve Founder; Ultimate ve Founder güçlü sürümü alır.');
    expect([...dizeler({ ...e, kararRef: undefined })].filter((s) => /\brank/i.test(s))).toEqual([]);
    expect([...dizeler(t)].filter((s) => /rütbe/i.test(s))).toEqual([]);
  });

  it('L3 ortak ⓘ: 1/2/3 tuş cümlesi 0, yuva düğmeleri', () => {
    expect(en('lfa')['lfa.powers'].prototip).toBe('The slot buttons.');
    expect(tr('lfa')['lfa.powers'].prototip).toBe('Yuva düğmeleri.');
    expect(en('lfa')['lfa.reflex'].nasil[4]).toBe("A slot's button fires the active power of the item in it, once per run.");
    expect(tr('lfa')['lfa.reflex'].nasil[4]).toBe('Yuva düğmesi, o yuvadaki eşyanın aktif gücünü koşuda bir kez ateşler.');
    const tum = cumleler(['info', 'info-tr']);
    expect(tum.length).toBeGreaterThan(1000);
    expect(tum.filter((c) => /\bkeys 1, 2 and 3\b|\b1, 2 ve 3 tuş/i.test(c))).toEqual([]);
  });

  it('D1 defter (onay 116): onaysız defterler boş, onaylı defter canlı bayta çivili', () => {
    const d = oku('info-tr-onay.json');
    for (const y of TR_466) {
      expect(d.onaysiz.tr).not.toContain(y);
      expect(SOZ_374_INFO_ONAYSIZ).not.toContain(y);
      expect(d.muhur.tr[y]).toMatch(/^[0-9a-f]{12}$/);
    }
    expect(SOZ_466_ONAYSIZ).toEqual([]);
    expect(SOZ_466_ONAYLI.every((x) => x.onay === 'onay 116')).toBe(true);
    const canli = [
      en('lfa')['lfa.focus'].nedir, en('overlay')['overlay.purchase'].nedir, en('overlay')['overlay.purchase'].nasil[0],
      en('lfa')['lfa.powers'].prototip, en('lfa')['lfa.reflex'].nasil[4], KAYIP_BEYANI.tr,
    ].map(sha12);
    expect(SOZ_466_ONAYLI.map((x) => x.sha)).toEqual(canli);
  });
});
