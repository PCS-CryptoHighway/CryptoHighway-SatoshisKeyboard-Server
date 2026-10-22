/**
 * KEYBOARD SEED AÇIKLAMASI = MOTOR · Server Blok 346 (onay 47 D-8 + kuyruk; KARAR 103 a · 109 · 111)
 *
 * Motor (ölçüldü, c3c6ef87 → 00e49dd3 değişmedi):
 *   `deployment.service.ts` `resolveKeyboardMultiplier` → `leverage = Math.min(level, MAX_KEYBOARD_LEVEL) + 1`,
 *   `MAX_KEYBOARD_LEVEL = 11010` → tavan 11011x (`activeMission.schema.ts` `powerMultiplier.max(11011)`).
 *   Kademe sınırı `refinement.service.ts` `getTierInfo`: Standard 0–9 (+0..+9) · Paragon 10–1009
 *   (`STANDARD_MAX` = Paragon +0) · Ancient 1010–11009 (`PARAGON_MAX` = Ancient +0) · Primal Ancient 11010 (MAX).
 *   Eski cümle "+0 = 1x, +1 = 2x, … +999 = 1000x" motoru söylemiyordu: Standard'da +999 yok, Paragon +999 =
 *   seviye 1009 = 1010x, tavan 1000x değil 11011x.
 *
 *   K1 EN seed (`item.seed.json`) bayt bayt · K2 TR seed (`content-translation.seed.ts`) bayt bayt, «Trade» 0
 *   K3 cümledeki her durak motorun değeri (kademe tabanı → `DAL_KAYDI.KEYBOARD.oku`; motor kaynağı formülü taşır)
 *   K4 "her seviye +1x" motorda doğru · eski "+999 = 1000x" EN+TR 0
 *   K5 Reader DB onarım betiği (`scripts/keyboard-aciklama-346-onar.sh`) cümleleri + maxLevel seed ile bayt bayt aynı
 *   K6 (346 eki) yorum ve metadata da motoru söyler: `metadata.maxLevel` = `MAX_KEYBOARD_LEVEL` (11010; okuyan kod 0,
 *      yine de yalan veri kalmaz — KARAR 109) · motor docstring'i ve blueprint KEYBOARD yorumunda 1000x / +999 tavanı 0
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { DAL_KAYDI } from '../../src/features/items/kunye/kunye.katalog';
import { PARAGON_MAX, STANDARD_MAX } from '../../src/features/refinement/refinement.service';

const KOK = join(__dirname, '../..');
const oku = (yol: string) => readFileSync(join(KOK, yol), 'utf-8');

const EN =
  'Equip in slot 3 to unlock trading. Each enhancement level adds 1x leverage: Standard +0 = 1x, Paragon +0 = 11x, Ancient +0 = 1,011x, Primal Ancient = 11,011x (the ceiling).';
const TR =
  'İşlem yapmak için 3. yuvaya kuşan. Her geliştirme seviyesi kaldıraca 1x ekler: Standard +0 = 1x, Paragon +0 = 11x, Ancient +0 = 1.011x, Primal Ancient = 11.011x (tavan).';

const enSeed = () =>
  (JSON.parse(oku('src/seed/item.seed.json')) as Array<{ itemCode?: string; description?: string }>).find(
    (i) => i.itemCode === 'KEYBOARD',
  )!.description!;
const trSeed = () => {
  const m = oku('src/seed/content-translation.seed.ts').match(/\n {2}KEYBOARD:\s*\n?\s*(['"])((?:(?!\1).)*)\1,/);
  return m![2]!;
};
const motor = (level: number) => DAL_KAYDI.KEYBOARD!.oku(level);
const sayi = (s: string) => Number(s.replace(/[.,]/g, ''));

describe('Blok 346 · KEYBOARD seed açıklaması = motor (KARAR 109 · 111)', () => {
  test('K1 EN seed bayt bayt', () => {
    expect(enSeed()).toBe(EN);
  });

  test('K2 TR seed bayt bayt · «Trade» 0 (KARAR 103 a)', () => {
    expect(trSeed()).toBe(TR);
    expect(trSeed()).not.toMatch(/trad/i);
  });

  test('K3 her durak motorun değeri (EN + TR)', () => {
    const src = oku('src/features/leverage/deployment/deployment.service.ts');
    expect(src).toMatch(/const MAX_KEYBOARD_LEVEL = 11010;/);
    expect(src).toMatch(/return \{ leverage: cappedLevel \+ 1, keyboardLevel: rawLevel \};/);
    const taban: Record<string, number> = { Standard: 0, Paragon: STANDARD_MAX, Ancient: PARAGON_MAX };
    for (const metin of [enSeed(), trSeed()]) {
      const duraklar = [...metin.matchAll(/(Standard|Paragon|Ancient) \+0 = ([\d.,]+)x/g)];
      expect(duraklar.map((d) => d[1])).toEqual(['Standard', 'Paragon', 'Ancient']);
      for (const d of duraklar) expect(sayi(d[2]!)).toBe(motor(taban[d[1]!]!));
      const tavan = metin.match(/Primal Ancient = ([\d.,]+)x/);
      expect(sayi(tavan![1]!)).toBe(motor(11010));
      expect(motor(11010)).toBe(motor(99_999)); // gerçekten tavan
    }
  });

  test('K4 her seviye +1x motorda doğru · eski +999 = 1000x 0', () => {
    for (const l of [0, 9, 10, 1009, 1010, 11009]) expect(motor(l + 1) - motor(l)).toBe(1);
    for (const metin of [enSeed(), trSeed()]) {
      expect(metin).not.toMatch(/\+999|1000x|1\.000x|1,000x/);
    }
  });

  test('K5 Reader onarım betiği cümleleri = seed', () => {
    const betik = oku('scripts/keyboard-aciklama-346-onar.sh');
    expect(betik).toContain(`export YENI_KEYBOARD="${EN}"`);
    expect(betik).toContain(`export YENI_TR_KEYBOARD="${TR}"`);
    expect(betik).toContain('export YENI_KEYBOARD_MAXLEVEL="11010"');
  });

  test('K6 yorum + metadata = motor: maxLevel 11010 · 1000x / +999 tavanı 0', () => {
    const src = oku('src/features/leverage/deployment/deployment.service.ts');
    const tavan = Number(src.match(/const MAX_KEYBOARD_LEVEL = (\d+);/)![1]);
    const meta = (JSON.parse(oku('src/seed/item.seed.json')) as Array<{ itemCode?: string; metadata?: { maxLevel?: number } }>).find(
      (i) => i.itemCode === 'KEYBOARD',
    )!.metadata!;
    expect(meta.maxLevel).toBe(tavan);
    expect(meta.maxLevel).toBe(11010);
    const doc = src.slice(src.indexOf('Resolves powerMultiplier from the equipped Keyboard item.'), src.indexOf('const resolveKeyboardMultiplier'));
    expect(doc.length).toBeGreaterThan(100); // docstring bulundu
    expect(doc).not.toMatch(/1000x|1,000x|\+999\)? →/);
    expect(doc).toMatch(/11011x/);
    const bp = oku('src/features/items/item.blueprint.ts').split('\n').find((l) => l.includes('KeyboardMaster'))!;
    expect(bp).not.toMatch(/1000x/);
    expect(bp).toMatch(/11011x/);
  });
});
