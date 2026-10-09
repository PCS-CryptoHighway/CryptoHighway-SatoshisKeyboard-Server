/**
 * SK TR · eşya "Keyboard" → klavye (Blok 128, 2026-10-09; DERSLER KARAR 57 d)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Neden: KARAR 57 (d) eşyanın TR adını **klavye** yaptı (KLAVYELER · SENİN
 * KLAVYEN · Deneme klavyeleri · Henüz klavye yok; ⓘ "Trial Keyboard" →
 * deneme klavyesi) ve İngilizce kelimeye TR ek takılmasını yasakladı.
 * **Keyboard** yalnız dünya/çip/çekmece/sekme adında, "Satoshi's Keyboard"da
 * ve nadirlik sözlü özel eşya adında kalır. Blok 124 denetimi (SOR-1,
 * `DENETIM-TR-ONAY-2026-10-09.md` §J) onaylı Server TR'de eşya rolünde
 * "Keyboard" ölçtü; bu dilim aynı roldeki her yeri tarar (i18n `ors` 9 ·
 * `engelMetni` 3 · ⓘ ch 23 + forge 9).
 *
 *   K1 i18n TR: eşya rolünde "Keyboard" 0 — her geçiş ya "Satoshi's Keyboard"
 *      ya da aşağıdaki istisna satırı (dünya/bölüm/çip/çekmece/sekme adı)
 *   K2 istisna bayat değil: her istisna anahtarı var, TR'si listelenen değer,
 *      "Keyboard" taşır ve EN ile aynı (ad EN = TR)
 *      (Blok 146: MASTER_TIER kademe istisnası DÜŞTÜ — Blok 140 SOR-2)
 *   K3 ⓘ TR: "Satoshi's Keyboard" dışında "Keyboard" 0
 *   K4 kod TR: `engelMetni` (her engel, her kademe) + `src` `tr:` dizeleri 0;
 *      istisnasız. Blok 128 `MASTER_TIER` "<Kademe> Keyboard için…"u RC-I9
 *      nadirlik sözlü özel ad saydı; Blok 140 denetimi (`DENETIM-TR-ONAY-2-
 *      2026-10-09.md` §B SOR-2) hükmetti: EN cins isim ("A <tier> keyboard"),
 *      RC-I9 yalnız eşya ADI olarak basılan satır içindir → "<Kademe> klavye
 *      için…" (Blok 146; K4 kod sayımı LEGEND_LOST · TRIAL · MASTER_TIER = 3)
 *   K5 KARAR 57 d'nin adıyla andığı biçimler yerinde
 *   K6 aynı rol aynı söz: `engelMetni` TRIAL / LEGEND_LOST TR **ve EN** = i18n
 *      `ors:engel.trial` / `ors:engel.kayip` bayt bayt (EN: Blok 146, denetim
 *      Not-3 — kod tipografik ’, ors düz '); ⓘ forge.trial.prototip ekrandaki
 *      cümleyi aynen anar (KARAR 58)
 *   K7 değişen i18n satırları yazıldığında `onaysiz.tr`deydi (yazan onaylamaz,
 *      KARAR 81); Blok 140 okudu (9 ONAY), Blok 146 çıkardı → defterde değil,
 *      TR'leri okunan cümleye kilitli (`i18n-tr-onay-140.test.ts` P2)
 */
import fs from 'fs';
import path from 'path';
import { engelMetni, type EngelKodu } from '../../src/features/sk-forge/engel.rules';
import { TIERS, type Tier } from '../../src/features/sk-klavye/keyboard.rules';

const KOK = path.resolve(__dirname, '../..');
const SK = path.join(KOK, 'src/content/sk');
const json = (p: string) => JSON.parse(fs.readFileSync(p, 'utf8'));
const grup = (dil: 'en' | 'tr', g: string): Record<string, string> => json(path.join(SK, 'i18n', dil, `${g}.json`));
const gruplar = () => fs.readdirSync(path.join(SK, 'i18n/tr')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));

/** "Satoshi's Keyboard" (' ya da ’) dışında kalan her "keyboard" geçişi, ekiyle. */
export const esyaKeyboard = (s: string): string[] =>
  [...s.matchAll(/keyboard[’']?[\p{L}]*/giu)]
    .filter((m) => !/Satoshi[’']s $/i.test(s.slice(Math.max(0, (m.index ?? 0) - 10), m.index)))
    .map((m) => m[0]);

/** KARAR 57 d istisnaları: dünya/bölüm/çip/çekmece/sekme adı (EN = TR). */
export const ISTISNA: Readonly<Record<string, string>> = {
  'bolum:keyboard.legend': 'KEYBOARD · LEGEND',
  'bolum:keyboard.workshop': 'KEYBOARD · WORKSHOP',
  'cekmece:keyboard': 'KEYBOARD',
  'cip:keyboard': 'KEYBOARD',
  'sekme:keyboard': 'Keyboard',
};

/** Bu dilimin değiştirdiği i18n satırları (KARAR 81: onaysız defterine girdi; Blok 140 okudu, 146 çıkardı). */
export const DEGISEN = [
  'ors:defter.klavye',
  'ors:durum.kapali',
  'ors:durum.oturum',
  'ors:engel.kayip',
  'ors:engel.trial',
  'ors:merdiven.sizinki',
  'ors:secici.baslik',
  'ors:secici.klavyeler',
  'ors:secici.klavyeyok',
] as const;

const yapraklar = (o: unknown, yol: string[] = [], out: Array<[string, string]> = []): Array<[string, string]> => {
  if (typeof o === 'string') out.push([yol.join(' › '), o]);
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) yapraklar(v, [...yol, k], out);
  return out;
};

const KODLAR: EngelKodu[] = [
  'LEGEND_LOST', 'TRIAL', 'MAX', 'MASTER_MISSING', 'MASTER_LEVEL', 'MASTER_TIER', 'MATERIAL_REQUIRED',
  'MATERIAL_NOT_IDENTICAL', 'MATERIAL_IN_USE', 'NO_COPY_SCROLL', 'NO_BOOST_SCROLL', 'NO_GOLD', 'NO_FUNDS', 'NO_KEYS',
];
const engelTrleri = (): Array<[string, string]> =>
  KODLAR.flatMap((kod): Array<[string, string]> =>
    kod === 'MASTER_TIER'
      ? TIERS.map((t): [string, string] => [`${kod}/${t.id}`, engelMetni({ kod, kademe: t.id as Tier }).tr])
      : [[kod, engelMetni({ kod, seviye: 3, gold: 1500, usd: 10, keys: 100, haveKeys: 0, keysEarnable: true }).tr]],
  );

const tsDosyalari = (d: string): string[] =>
  fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? tsDosyalari(path.join(d, e.name)) : e.name.endsWith('.ts') ? [path.join(d, e.name)] : [],
  );

describe('SK TR · eşya Keyboard → klavye (Blok 128, KARAR 57 d)', () => {
  it('K1 · i18n TR: eşya rolünde Keyboard 0 (Satoshi\'s Keyboard ve istisna adları dışında)', () => {
    const ihlal = gruplar().flatMap((g) =>
      Object.entries(grup('tr', g))
        .filter(([k, v]) => esyaKeyboard(v).length > 0 && ISTISNA[`${g}:${k}`] !== v)
        .map(([k, v]) => `${g}:${k} «${v}»`),
    );
    expect(ihlal).toEqual([]);
  });

  it('K2 · istisna bayat değil: anahtar var, TR = listelenen ad, Keyboard taşır, EN = TR', () => {
    const bayat = Object.entries(ISTISNA).flatMap(([b, deger]) => {
      const [g, k] = [b.slice(0, b.indexOf(':')), b.slice(b.indexOf(':') + 1)];
      const tr = fs.existsSync(path.join(SK, 'i18n/tr', `${g}.json`)) ? grup('tr', g)[k] : undefined;
      const en = fs.existsSync(path.join(SK, 'i18n/en', `${g}.json`)) ? grup('en', g)[k] : undefined;
      return tr === deger && esyaKeyboard(deger).length > 0 && en === tr ? [] : [`${b}: TR «${tr}» EN «${en}» (liste «${deger}»)`];
    });
    expect(bayat).toEqual([]);
  });

  it('K3 · ⓘ TR: Satoshi\'s Keyboard dışında Keyboard 0', () => {
    const dir = path.join(SK, 'info-tr');
    const ihlal = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.json'))
      .flatMap((f) => yapraklar(json(path.join(dir, f))).filter(([, v]) => esyaKeyboard(v).length > 0).map(([y, v]) => `${f} › ${y}: «${v}»`));
    expect(ihlal).toEqual([]);
  });

  it('K4 · kod TR: engelMetni her engel/kademe + src tr: dizeleri — Keyboard 0 (istisnasız)', () => {
    const engel = engelTrleri()
      .filter(([, tr]) => esyaKeyboard(tr).length > 0)
      .map(([k, tr]) => `${k}: «${tr}»`);
    expect(engel).toEqual([]);
    // Blok 128'de düzeltilen 2 (LEGEND_LOST · TRIAL) + Blok 146'da MASTER_TIER = 3 kod; üçü de klavye der.
    const klavye = (['LEGEND_LOST', 'TRIAL', 'MASTER_TIER'] as const).filter((kod) =>
      engelTrleri().filter(([k]) => k === kod || k.startsWith(`${kod}/`)).every(([, tr]) => /klavye/.test(tr)),
    );
    expect(klavye).toEqual(['LEGEND_LOST', 'TRIAL', 'MASTER_TIER']);
    // engel.rules.ts yukarıda çağrıyla ölçülür (şablon dizesi kademe adını çalışırken alır).
    const kod = tsDosyalari(path.join(KOK, 'src')).filter((p) => !p.endsWith('sk-forge/engel.rules.ts')).flatMap((p) =>
      fs
        .readFileSync(p, 'utf8')
        .split('\n')
        .map((satir, i) => [satir, i + 1] as const)
        .filter(([satir]) => /\btr\s*:\s*[`'"]|_TR\b[^=]*=\s*[`'"]/.test(satir) && !/^\s*(\/\/|\*)/.test(satir))
        .filter(([satir]) => esyaKeyboard(satir.slice(satir.search(/\btr\s*:|_TR\b/))).length > 0)
        .map(([satir, n]) => `${path.relative(KOK, p)}:${n} ${satir.trim()}`),
    );
    expect(kod).toEqual([]);
  });

  it('K5 · KARAR 57 d biçimleri: KLAVYELER · SENİN KLAVYEN · Deneme klavyeleri · Henüz klavye yok · deneme klavyesi', () => {
    const ors = grup('tr', 'ors');
    expect({
      klavyeler: ors['secici.klavyeler'],
      sizinki: ors['merdiven.sizinki'],
      trial: ors['engel.trial'],
      yok: ors['secici.klavyeyok'],
      defter: ors['defter.klavye'],
    }).toEqual({
      klavyeler: 'KLAVYELER',
      sizinki: 'SENİN KLAVYEN',
      trial: 'Deneme klavyeleri reforge edilemez.',
      yok: 'Henüz klavye yok.',
      defter: 'Klavye',
    });
    const forge = json(path.join(SK, 'info-tr/forge.icerik.tr.json')).sayfalar['forge.trial'];
    expect(forge.baslik).toMatch(/deneme klavyesi/);
  });

  it('K6 · aynı söz: engelMetni TRIAL/LEGEND_LOST TR + EN = ors:engel.trial/kayip; ⓘ ekrandaki cümleyi anar', () => {
    const ors = grup('tr', 'ors');
    const orsEn = grup('en', 'ors');
    expect(engelMetni({ kod: 'TRIAL' }).tr).toBe(ors['engel.trial']);
    expect(engelMetni({ kod: 'LEGEND_LOST' }).tr).toBe(ors['engel.kayip']);
    expect(engelMetni({ kod: 'TRIAL' }).en).toBe(orsEn['engel.trial']);
    expect(engelMetni({ kod: 'LEGEND_LOST' }).en).toBe(orsEn['engel.kayip']);
    const prototip: string = json(path.join(SK, 'info-tr/forge.icerik.tr.json')).sayfalar['forge.trial'].prototip;
    expect(prototip).toContain(`“${engelMetni({ kod: 'TRIAL' }).tr}”`);
  });

  it('K7 · değişen i18n satırları Blok 140 okudu, defterden çıktı (onay okuyanındır)', () => {
    const onaysiz: string[] = json(path.join(SK, 'index.json')).i18n.onaysiz.tr;
    expect(DEGISEN.filter((b) => onaysiz.includes(b))).toEqual([]);
  });
});
