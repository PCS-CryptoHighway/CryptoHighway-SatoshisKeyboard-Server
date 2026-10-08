/**
 * Server metninde "bankrol / bankroll" 0 — stake rolü TR YATIRILAN, EN STAKE (DERSLER KARAR 59 k)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * 10-08: iOS tur 16 (`tr_yatirilan_nadirlik_guard`) istemcide "bankrol"ü
 * kapattı; Server'da 402 hata metinleri "match bankroll", LFK bayrak açıklaması
 * "maç bankrolu" diyordu. İçerik (ⓘ, i18n, kaynak izi) `tr-kulvar-yatirilan`
 * Y1 ile zaten taranıyor; bu dosya `src` altındaki her .ts dosyasının KOD
 * metnini (string ve template literal) tarar: hata mesajı, bayrak açıklaması,
 * defter satırı açıklaması.
 *
 *  B1 — `src/**\/*.ts` string/template literal'ında "bankrol…" / "bankroll…"
 *       sözcüğü yok (TR ve EN).
 *  B2 — kod adı kalır: `bankrollP1x`, `bankrollUsd`, `MAC_BANKROLU_P1X` gibi
 *       camelCase / SNAKE parçası sözcük sayılmaz (KARAR 59 o).
 *  B3 — öz sermaye (equity, "özsermaye", `ozSermaye`) ayrı roldür; bu nöbet
 *       ona bakmaz.
 *  Ö  — vakum tabanı + öz-sınav: kural bozuk örneği yakalar, kod adını geçirir.
 *
 * Yorumlar (JSDoc/Swagger dahil) taranmaz: oyuncuya çıkmaz.
 * Saf test: veritabanı ve Redis yok.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';
import * as ts from 'typescript';

const KOK = join(__dirname, '../..');
const SRC = join(KOK, 'src');

function tsDosyalari(dizin: string, cik: string[] = []): string[] {
  for (const ad of readdirSync(dizin)) {
    const yol = join(dizin, ad);
    if (statSync(yol).isDirectory()) tsDosyalari(yol, cik);
    else if (ad.endsWith('.ts') && !ad.endsWith('.d.ts')) cik.push(yol);
  }
  return cik;
}

export type Bulgu = { yer: string; metin: string };

/** Sözcük: önü harf/rakam/_ değil; ardı küçük harf ekiyle biter, büyük harf/rakam/_ ile sürmez. */
const BANKROL = /(?<![A-Za-z0-9_])(?:[Bb]ankroll?[a-zçğıöşü]*|BANKROLL?[A-ZÇĞİÖŞÜ]*)(?![A-Za-z0-9_])/u;

export function metindeBankrol(metin: string): boolean {
  return BANKROL.test(metin);
}

export function literalTara(kaynak: string, ad = 'x.ts'): Bulgu[] {
  const sf = ts.createSourceFile(ad, kaynak, ts.ScriptTarget.Latest, true);
  const cik: Bulgu[] = [];
  const ekle = (n: ts.Node, metin: string) => {
    if (!metindeBankrol(metin)) return;
    // Tip konumundaki literal (`Pick<X, 'bankrollP1x'>`) alan adıdır; B2 zaten geçirir.
    const { line } = sf.getLineAndCharacterOfPosition(n.getStart(sf));
    cik.push({ yer: `${ad}:${line + 1}`, metin });
  };
  const gez = (n: ts.Node): void => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) ekle(n, n.text);
    else if (ts.isTemplateExpression(n)) ekle(n, [n.head.text, ...n.templateSpans.map((s) => s.literal.text)].join(' '));
    ts.forEachChild(n, gez);
  };
  gez(sf);
  return cik;
}

describe('Server metninde bankrol 0 (KARAR 59 k: TR yatırılan, EN stake)', () => {
  const dosyalar = tsDosyalari(SRC);

  it('Ö vakum: src altında yeterince .ts dosyası taranıyor', () => {
    expect(dosyalar.length).toBeGreaterThan(300);
    const hepsi = dosyalar.flatMap((f) => literalTara(readFileSync(f, 'utf-8'), relative(KOK, f)));
    expect(Array.isArray(hepsi)).toBe(true);
  });

  it('B1 · src string/template literal\'larında bankrol/bankroll sözcüğü yok', () => {
    const bulgular = dosyalar.flatMap((f) => literalTara(readFileSync(f, 'utf-8'), relative(KOK, f)));
    expect(bulgular).toEqual([]);
  });

  describe('Ö öz-sınav', () => {
    it('bozuk örnekleri yakalar (TR ek, EN, template, büyük harf)', () => {
      expect(literalTara(`throw new Error('Not enough virtual dollars for the match bankroll');`)).toHaveLength(1);
      expect(literalTara(`const d = 'odak seansı 1.000 $ maç bankrolu.';`)).toHaveLength(1);
      expect(literalTara('const d = `SK focus ${id} bankroll $${usd}`;')).toHaveLength(1);
      expect(literalTara(`const d = 'BANKROLL';`)).toHaveLength(1);
      expect(literalTara(`const d = 'Bankrolün MAIN\\'e döner';`)).toHaveLength(1);
    });
    it('B2 · kod adlarını ve yorumları geçirir', () => {
      expect(literalTara(`type T = Pick<X, 'bankrollP1x' | 'bankrollUsd'>;`)).toEqual([]);
      expect(literalTara(`const k = 'MAC_BANKROLU_P1X';`)).toEqual([]);
      expect(literalTara(`// maç bankrolu MAIN'e döner\nconst a = 1;`)).toEqual([]);
      expect(literalTara(`/** bankrol 1.000 $ */\nconst a = 1;`)).toEqual([]);
      expect(literalTara(`const o = { bankrollP1x: 1 };`)).toEqual([]);
    });
    it('B3 · öz sermaye ve yatırılan/stake yeşil', () => {
      expect(literalTara(`const d = 'özsermaye büyüklüğün %0,2\\'si';`)).toEqual([]);
      expect(literalTara(`const d = 'Not enough virtual dollars for the match stake';`)).toEqual([]);
      expect(literalTara(`const d = 'odak seansında yatırılan tutar 1.000 $.';`)).toEqual([]);
    });
  });
});
