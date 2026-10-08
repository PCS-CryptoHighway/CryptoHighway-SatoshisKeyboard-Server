/**
 * TR KUŞAN NÖBETİ — Türkçe yüzeyde equip "kuşan · KUŞANILI", unequip "Çıkar";
 * TAK / TAKILI / giy 0 (DERSLER KARAR 59 b · Server, 2026-10-08
 * `sk-tr-kusan-yaldiz`)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * KARAR 59 (b): equip **kuşan · KUŞANILI**, unequip **Çıkar**; TAK/TAKILI/giy
 * 0. Blok 44'ün kuşan aynası (hat-ocağı, seyirci) `kullanim-yaldizi`
 * içeriğini kapsamadı: yaldız kuralı "bu parça takılıyken", boş durumlar
 * "Bir parçayı tak" ve "Takılı bir kimlik parçası yok" diyordu; overlay ⓘ
 * "Giydiğin doktrinin" (EN "your worn doctrine" = kuşanılan doktrin).
 *
 *  T1 TR ⓘ — `src/content/sk/info-tr/*.json` her metin değerinde equip "tak-/giy-" yok.
 *  T2 TR i18n — `src/content/sk/i18n/tr/*.json` her değerde yok.
 *  T3 TR ALANI — `src/**\/*.ts` içinde adı `tr`, `tr…` (trMetin) ya da `…Tr`/`…TR`
 *     olan alanın dize değerinde yok. TypeScript AST ile okunur: `'a' + 'b'`
 *     birleştirmesinin ikinci satırı da görülür (B3'ün kör noktası kapandı).
 *  T4 ÇAPA — karar sözü kendi yerinde: yaldız kuralı "kuşanılıyken", iki boş
 *     durum "kuşan" / "Kuşanılı", overlay ⓘ "Kuşandığın doktrinin".
 *  T5 VAKUM — taranan yüzey sayıları tabanın altına düşmez; istisna canlı.
 *
 * Metin önce `toLocaleLowerCase('tr')` ile küçültülür (TAKILI → takılı,
 * İ → i); JS `/i` bayrağına I/ı katlaması bırakılmaz.
 *
 * Equip biçimleri: tak (emir) · takılı… (takılıyken, takılıydı) · taktığ… ·
 * taktı · takmak · takar… · takınca · takıp · takabil… · takmadan · takılmış ·
 * takılmamış · giy (emir) · giydiğ… · giydi · giymelisin · giyili…
 * Equip DIŞI, dokunulmaz: takıl- = stuck/hang (takıldı, takılır, takılıp,
 * takıldığını), takma ad (nickname), takas, takip, takım, takvim; "altını
 * giymezler" (EN "do not wear the gold", yaldız görünümü) ve "taç giyer"
 * (EN "wears a crown") — eşleşmez, istisna gerekmez.
 *
 * Sınır (ölçülemeyen): kod yorumu, log sebebi, iç tasarım alanları (`onSart`,
 * `kanit`, `gunSayisiGerekce`, `kaynak-izi/kayit.json`) oyuncuya çıkmaz,
 * taranmaz (KARAR 59 o); hukuki metin (`legal.route.ts`) Reader'da.
 *
 * Saf test: veritabanı ve Redis yok.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';
import * as ts from 'typescript';

const KOK = join(__dirname, '../..');
const SRC = join(KOK, 'src');
const HARF = 'a-zçğıöşüâîû';
const BICIM = [
  'tak',
  'takılı[a-zçğıöşü]*',
  'taktığ[a-zçğıöşü]*',
  'takt[ıi]',
  'takmak',
  'takar[a-zçğıöşü]*',
  'takınca',
  'takıp',
  'takabil[a-zçğıöşü]*',
  'takmadan',
  'takılmış',
  'takılmamış',
  'giy',
  'giydiğ[a-zçğıöşü]*',
  'giydi',
  'giymelisin',
  'giyili[a-zçğıöşü]*',
].join('|');
const EQUIP = new RegExp(`(^|[^${HARF}])(${BICIM})(?![${HARF}])`);

/** İstisna: dosya (KOK'a göre), değer (dosyada birebir), KARAR. Bugün boş. */
const ISTISNA: { dosya: string; deger: string; karar: string }[] = [];

function istisnasiz(dosya: string, metin: string): string {
  for (const i of ISTISNA) if (i.dosya === dosya) metin = metin.split(i.deger).join('');
  return metin;
}

function ihlal(metin: string): string | null {
  const m = EQUIP.exec(metin.toLocaleLowerCase('tr'));
  return m ? m[2] : null;
}

function tsDosyalari(dizin: string, cik: string[] = []): string[] {
  for (const ad of readdirSync(dizin)) {
    const yol = join(dizin, ad);
    if (statSync(yol).isDirectory()) tsDosyalari(yol, cik);
    else if (ad.endsWith('.ts') && !ad.endsWith('.d.ts')) cik.push(yol);
  }
  return cik;
}

function jsonDegerleri(o: unknown, on = '', cik: [string, string][] = []): [string, string][] {
  if (typeof o === 'string') cik.push([on, o]);
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) jsonDegerleri(v, on ? `${on}.${k}` : k, cik);
  return cik;
}

function jsonTara(dizin: string): { ihlal: string[]; deger: number; dosya: number } {
  const bulgu: string[] = [];
  let deger = 0;
  const dosyalar = readdirSync(dizin).filter((f) => f.endsWith('.json'));
  for (const f of dosyalar) {
    const yol = join(dizin, f);
    const goreli = relative(KOK, yol);
    for (const [anahtar, v] of jsonDegerleri(JSON.parse(readFileSync(yol, 'utf-8')))) {
      deger++;
      const s = ihlal(istisnasiz(goreli, v));
      if (s) bulgu.push(`${goreli} ${anahtar} [${s}]: ${v.slice(0, 120)}`);
    }
  }
  return { ihlal: bulgu, deger, dosya: dosyalar.length };
}

const TR_AD = /^(tr|TR|tr[A-Z]\w*|\w+(?:Tr|TR))$/;

/** Bir ifadenin dize parçaları; `+` birleştirmesi tek dize olur. */
function dizeler(n: ts.Node, cik: string[] = []): string[] {
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) cik.push(n.text);
  else if (ts.isTemplateExpression(n)) cik.push(n.head.text + n.templateSpans.map((s) => ' ' + s.literal.text).join(''));
  else if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    cik.push([...dizeler(n.left, []), ...dizeler(n.right, [])].join(''));
  } else ts.forEachChild(n, (c) => void dizeler(c, cik));
  return cik;
}

function trAlanTara(): { ihlal: string[]; alan: number } {
  const bulgu: string[] = [];
  let alan = 0;
  for (const yol of tsDosyalari(SRC)) {
    const goreli = relative(KOK, yol);
    const kaynak = readFileSync(yol, 'utf-8');
    const sf = ts.createSourceFile(yol, kaynak, ts.ScriptTarget.Latest, true);
    const gez = (n: ts.Node): void => {
      if (ts.isPropertyAssignment(n)) {
        const ad = n.name.getText(sf).replace(/['"]/g, '');
        if (TR_AD.test(ad)) {
          const satir = sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
          for (const d of dizeler(n.initializer)) {
            alan++;
            const s = ihlal(istisnasiz(goreli, d));
            if (s) bulgu.push(`${goreli}:${satir} ${ad} [${s}]: ${d.slice(0, 120)}`);
          }
          return;
        }
      }
      ts.forEachChild(n, gez);
    };
    gez(sf);
  }
  return { ihlal: bulgu, alan };
}

const BILGI = join(SRC, 'content/sk/info-tr');
const I18N = join(SRC, 'content/sk/i18n/tr');

describe('TR kuşan — KARAR 59 b', () => {
  it('T1 TR ⓘ metninde equip "tak-/giy-" yok', () => {
    expect(jsonTara(BILGI).ihlal).toEqual([]);
  });

  it('T2 TR i18n değerinde equip "tak-/giy-" yok', () => {
    expect(jsonTara(I18N).ihlal).toEqual([]);
  });

  it('T3 TR alanının dize değerinde (çok satırlı birleştirme dahil) equip "tak-/giy-" yok', () => {
    expect(trAlanTara().ihlal).toEqual([]);
  });

  it('T4 çapa: karar sözleri kendi yerinde', () => {
    const yaldiz = readFileSync(join(SRC, 'content/kullanim-yaldizi/kullanim-yaldizi.icerik.ts'), 'utf-8');
    expect(yaldiz).toContain('bu parça kuşanılıyken tamamlanan');
    expect(yaldiz).toContain('Bir parçayı kuşan, sayaç başlar.');
    expect(yaldiz).toContain('Kuşanılı bir kimlik parçası yok');
    const overlay = JSON.parse(readFileSync(join(BILGI, 'overlay.icerik.tr.json'), 'utf-8'));
    const nasil = jsonDegerleri(overlay).filter(([k]) => k.startsWith('sayfalar.overlay.achievement.nasil.'));
    expect(nasil.some(([, v]) => v.startsWith('Kuşandığın doktrinin'))).toBe(true);
  });

  it('T5 vakum: taranan yüzey tabanın altına düşmez; istisna tablosu canlı', () => {
    expect(jsonTara(BILGI).dosya).toBeGreaterThanOrEqual(30);
    expect(jsonTara(BILGI).deger).toBeGreaterThanOrEqual(1000);
    expect(jsonTara(I18N).dosya).toBeGreaterThanOrEqual(10);
    expect(trAlanTara().alan).toBeGreaterThanOrEqual(400);
    const curuk = ISTISNA.filter((i) => !readFileSync(join(KOK, i.dosya), 'utf-8').includes(i.deger));
    expect(curuk).toEqual([]);
  });
});
