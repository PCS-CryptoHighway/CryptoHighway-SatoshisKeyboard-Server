/**
 * Blok 400 · KARAR 120 D-3 A4 — Sefer «satın alınmış» satırında teçhizat rolü (2026-10-23)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * DERSLER KARAR 120 (b) (`KARAR-NOTU-120-COPY-TECHIZAT-2026-10-22.md` §2 D-3 A4): EN «Bought gear» —
 * seferdeki nesne kuşanılabilen `UserItem` (`sefer.service.ts` yasa ①) → equipment/gear/loadout rolü,
 * TR «teçhizat». Server kaynak; iOS 395 `soz_395` bu satırı `BEKLER_SERVER` diye tutar, Server inince siler.
 * Bayt orkestranındır (notun A4 önerisi); yazan onaylamaz (KARAR 81 c) → onay 90 okur.
 *
 *   T1 `satinAlinmisRetTr` = «Satın alınmış teçhizat sefere girmez. Yalnız kazandığın gider.»; EN aynen
 *   T2 rol taraması: EN eşi gear/equipment/loadout olan TR dize (TS `<ad>Tr|TR` ↔ `<ad>En|EN` · i18n en/tr ·
 *      ⓘ info ↔ info-tr) «parça»/«kurulum» taşımaz. Rol dışı «parça» (piece · part · slice · relic) EN'iyle
 *      ayrışır, sayılmaz (D9: ayrı şey ayrı söz).
 */
import fs from 'fs';
import path from 'path';
import { SEFER_METINLERI } from '../../src/features/sefer/sefer.icerik';

const KOK = path.resolve(__dirname, '../..');
const SRC = path.join(KOK, 'src');
const json = (p: string) => JSON.parse(fs.readFileSync(p, 'utf8'));

const ROL_EN = /gear|equip|loadout/i;
/** JS `/i` Türkçe I'yı katlamaz → önce `tr-TR` küçük harf. */
const SOZ = (v: string) => /parça|kurulum/u.test(v.toLocaleLowerCase('tr-TR'));

function* dizeler(o: unknown, yol = ''): Generator<[string, string]> {
  if (typeof o === 'string') yield [yol, o];
  else if (Array.isArray(o)) for (const [i, v] of o.entries()) yield* dizeler(v, `${yol}[${i}]`);
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) yield* dizeler(v, yol ? `${yol}.${k}` : k);
}

function* dosyalar(kok: string, uzanti: string): Generator<string> {
  for (const g of fs.readdirSync(kok, { withFileTypes: true })) {
    const p = path.join(kok, g.name);
    if (g.isDirectory()) yield* dosyalar(p, uzanti);
    else if (g.name.endsWith(uzanti)) yield p;
  }
}

/** Tırnaklı dize; `n` = tırnak grubunun numarası (geri başvuru). */
const DIZE = (n: number) => '([\'"`])((?:\\\\.|(?!\\' + n + ')[^\\\\])*)\\' + n;
const TR_ALAN = new RegExp(String.raw`(?:^|[\s{,])([A-Za-z_]\w*?)(Tr|TR)\s*:\s*` + DIZE(3), 'gmu');

function enEsi(metin: string, ad: string): string | undefined {
  const m = new RegExp(String.raw`(?:^|[\s{,])${ad}(?:En|EN)\s*:\s*` + DIZE(1), 'mu').exec(metin);
  return m?.[2];
}

function rolIsabetleri(): string[] {
  const isabet: string[] = [];
  for (const f of dosyalar(SRC, '.ts')) {
    const t = fs.readFileSync(f, 'utf8');
    for (const m of t.matchAll(TR_ALAN)) {
      const tr = m[4];
      const en = enEsi(t, m[1]);
      if (en && ROL_EN.test(en) && SOZ(tr)) isabet.push(`${path.relative(KOK, f)} ${m[1]}${m[2]}: «${tr}»`);
    }
  }
  const ciftler: [string, string][] = [];
  const i18n = path.join(SRC, 'content/sk/i18n');
  for (const g of fs.readdirSync(path.join(i18n, 'tr'))) ciftler.push([path.join(i18n, 'en', g), path.join(i18n, 'tr', g)]);
  const info = path.join(SRC, 'content/sk');
  for (const g of fs.readdirSync(path.join(info, 'info-tr'))) {
    ciftler.push([path.join(info, 'info', g.replace('.tr.json', '.json')), path.join(info, 'info-tr', g)]);
  }
  for (const [enF, trF] of ciftler) {
    if (!fs.existsSync(enF)) continue;
    const en = new Map(dizeler(json(enF)));
    for (const [k, v] of dizeler(json(trF))) {
      const e = en.get(k);
      if (e && ROL_EN.test(e) && SOZ(v)) isabet.push(`${path.relative(KOK, trF)} ${k}: «${v}»`);
    }
  }
  return isabet;
}

describe('Blok 400 · KARAR 120 D-3 A4 — Sefer teçhizat rolü', () => {
  it('T1 satinAlinmisRetTr «teçhizat»; EN aynen', () => {
    expect(SEFER_METINLERI.satinAlinmisRetTr).toBe('Satın alınmış teçhizat sefere girmez. Yalnız kazandığın gider.');
    expect(SEFER_METINLERI.satinAlinmisRetEn).toBe('Bought gear does not go out. Only what you won.');
  });

  it('T2 EN gear/equipment/loadout eşli TR dizede «parça»/«kurulum» 0 (tarayıcı Sefer satırını görüyor)', () => {
    expect(rolIsabetleri()).toEqual([]);
    // Vakum: tarayıcı Sefer'in EN/TR çiftini gerçekten eşliyor (aksi hâlde T2 boşuna yeşil olur).
    const t = fs.readFileSync(path.join(SRC, 'features/sefer/sefer.icerik.ts'), 'utf8');
    expect(enEsi(t, 'satinAlinmisRet')).toBe(SEFER_METINLERI.satinAlinmisRetEn);
  });
});
