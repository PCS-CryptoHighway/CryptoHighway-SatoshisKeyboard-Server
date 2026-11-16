/**
 * Onay 288 · Server içerik baytları (2026-11-16)
 *
 * `DENETIM-TR-ONAY-288.md` «Kesin baytlar» birebir uygulanırsa onaylıdır; bu süit
 * Server evindeki baytları sha256[:12] + karakter / UTF-8 bayt sayısıyla çiviler.
 *   G12 çekmece `caravan` — ad rolü (KURAL K-1): TR = EN `CARAVAN`; «KARAVAN» hiçbir
 *       Server söz tablosunda kalmaz (KURAL K-3). Cümledeki «kervan» bayt 0 (K-2).
 *   G17 çekmece `locker` — TR `KAZANIM DOLABI` (sayfa başlığı `locker.title` ile aynı söz);
 *       EN `LOCKER` değişmez. `orders` kanonik ad, iki dilde `ORDERS` (bayt 0).
 *   G15 Boost / Copy Scroll `Item.description` — KARAR 120 (a)'nın iki motorlu cümlesi: EN iki
 *       seed dosyasında (`master-items.seed.ts` · `start.ts`) aynı bayt, TR `ITEM_TR`'de; eski EN
 *       baytları seed'de 0. Var olan DB satırı için `scripts/scroll-aciklama-288-onar.sh` (Reader).
 */
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '../..');
const oku = (y: string) => JSON.parse(fs.readFileSync(path.join(KOK, y), 'utf8'));
const sha = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 12);
const olcu = (s: string) => [sha(s), [...s].length, Buffer.byteLength(s, 'utf8')];

const I18N_DIZIN = path.join(KOK, 'src/content/sk/i18n');
const DIZE = `'(?:[^'\\\\\\n]|\\\\.)*'|"(?:[^"\\\\\\n]|\\\\.)*"`;
const coz = (lit: string) => lit.slice(1, -1).replace(/\\(['"\\])/g, '$1');
const metin = (y: string) => fs.readFileSync(path.join(KOK, y), 'utf8');
const seedEn = (y: string, kod: string) =>
  coz(metin(y).match(new RegExp(`itemCode: '${kod}',[\\s\\S]{0,220}?description:\\s*(${DIZE})`))![1]);
const seedTr = (kod: string) => coz(metin('src/seed/content-translation.seed.ts').match(new RegExp(`\\b${kod}:\\s*(${DIZE})`))![1]);

const EN_C = oku('src/content/sk/i18n/en/cekmece.json');
const TR_C = oku('src/content/sk/i18n/tr/cekmece.json');

describe('Onay 288 · Server içerik baytları', () => {
  test('G12 cekmece caravan — TR = EN CARAVAN 85a3fa31d32e 7/7 (eski KARAVAN b1da5a5dd068)', () => {
    expect(olcu(EN_C.caravan)).toEqual(['85a3fa31d32e', 7, 7]);
    expect(olcu(TR_C.caravan)).toEqual(['85a3fa31d32e', 7, 7]);
  });

  test('G12 K-3 — «Karavan» hiçbir sk i18n değerinde yok (vakum: TR değer sayısı > 1000)', () => {
    let sayi = 0;
    const isabet: string[] = [];
    for (const dil of ['en', 'tr']) {
      for (const f of fs.readdirSync(path.join(I18N_DIZIN, dil)).filter((x) => x.endsWith('.json'))) {
        const d = JSON.parse(fs.readFileSync(path.join(I18N_DIZIN, dil, f), 'utf8')) as Record<string, string>;
        for (const [k, v] of Object.entries(d)) {
          if (dil === 'tr') sayi++;
          if (/karavan/i.test(v)) isabet.push(`${dil}/${f}:${k}`);
        }
      }
    }
    expect(isabet).toEqual([]);
    expect(sayi).toBeGreaterThan(1000);
  });

  test('G17 cekmece locker — EN LOCKER 891107bc8dd9 6/6 · TR KAZANIM DOLABI 147df0413a8b 14/14', () => {
    expect(olcu(EN_C.locker)).toEqual(['891107bc8dd9', 6, 6]);
    expect(olcu(TR_C.locker)).toEqual(['147df0413a8b', 14, 14]);
  });

  test('G17 cekmece orders — kanonik ad, iki dilde ORDERS d0d6efb188ea 6/6', () => {
    expect(olcu(EN_C.orders)).toEqual(['d0d6efb188ea', 6, 6]);
    expect(olcu(TR_C.orders)).toEqual(['d0d6efb188ea', 6, 6]);
  });

  const G15: Array<{ kod: string; en: [string, number, number]; tr: [string, number, number] }> = [
    { kod: 'REFINEMENT_BOOST_SCROLL', en: ['975743ca5e7a', 136, 136], tr: ['9291bcd47af3', 140, 149] },
    { kod: 'REFINEMENT_COPY_SCROLL', en: ['d6130e55271c', 188, 190], tr: ['2df2207f5c6d', 177, 192] },
  ];
  for (const { kod, en, tr } of G15) {
    test(`G15 ${kod} — EN ${en[0]} iki seed dosyasında aynı bayt · TR ${tr[0]} ITEM_TR`, () => {
      expect(olcu(seedEn('src/seed/master-items.seed.ts', kod))).toEqual(en);
      expect(olcu(seedEn('src/seed/start.ts', kod))).toEqual(en);
      expect(olcu(seedTr(kod))).toEqual(tr);
    });
  }

  test('G15 — eski EN baytları (13a6d93992fe · 1869f49c6472) seed\'de yok; uzun tire yalnız Copy Scroll', () => {
    for (const y of ['src/seed/master-items.seed.ts', 'src/seed/start.ts', 'src/seed/content-translation.seed.ts']) {
      expect(metin(y)).not.toContain('Use up to 5 per try');
      expect(metin(y)).not.toContain('Required for Paragon levels');
    }
    expect(seedEn('src/seed/start.ts', 'REFINEMENT_COPY_SCROLL')).toContain('\u2014');
    expect(seedTr('REFINEMENT_COPY_SCROLL')).toContain('\u2014');
    expect(seedEn('src/seed/start.ts', 'REFINEMENT_BOOST_SCROLL')).not.toContain('\u2014');
  });
});
