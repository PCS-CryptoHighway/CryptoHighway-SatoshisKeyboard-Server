/* eslint-disable */
/**
 * Prisma Json kesinlik nöbetinin STATİK tarayıcısı (tests/sk/prisma-json-kesinlik.test.ts › PJ1).
 *
 * Bağlamsal tip `ContextFlags.Completions` ile alınır: Prisma'nın generic
 * `create<T>({ data })` çağrısında düz `getContextualType` çıkarılmış T'yi (literalin
 * kendi tipini) döndürür; Completions kısıtı (`XOR<…CreateInput, …UncheckedCreateInput>`)
 * verir (2026-10-02 ölçüldü: düz çağrı 840 dosyada yalnız 1 yazım görüyordu).
 * Literal olmayan yük (`data: veri`) tipinin özelliklerinden kaynağa (src'deki
 * atamaya) inilir; inilemezse ihlal sayılır.
 *
 * Ayrı node sürecinde koşar: tam `src/` programı + 183 modellik Prisma tipleri
 * jest sandbox'ının heap'ini taşırıyor (2026-10-02 ölçüldü: OOM). Test bu dosyayı
 * `node … prisma-json-tarama.cjs '<KESIN_JSON_SUTUNLARI JSON>'` ile koşar,
 * stdout'taki JSON'u okur.
 *
 * Kural: `src/` içinde listedeki (tablo, sütun) çiftine Prisma YAZIM girdisi tipiyle
 * (`<Tablo>…(Create|Update)…Input`) verilen her değer ya yer tutucudur (`{}`, `[]`,
 * `Prisma.DbNull`, `Prisma.JsonNull`) ya da double taşıyamayan sabit (dize/şablon/
 * null/boolean/tamsayı sabitlerinden kurulu literal). Sütunu taşıyan bir yayılımın
 * (`...x`) ardından aynı literalde açık atama gelmelidir.
 */
const path = require('path');
const ts = require('typescript');

const YER_TUTUCU = new Set(['Prisma.DbNull', 'Prisma.JsonNull']);

/** Double taşıyamayan ifade mi (sözdizimsel). */
function doubleTasiyamaz(e) {
  if (ts.isParenthesizedExpression(e)) return doubleTasiyamaz(e.expression);
  if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e) || ts.isTemplateExpression(e)) return true;
  if (e.kind === ts.SyntaxKind.NullKeyword || e.kind === ts.SyntaxKind.TrueKeyword || e.kind === ts.SyntaxKind.FalseKeyword) return true;
  if (ts.isNumericLiteral(e)) return Number.isSafeInteger(Number(e.text.replace(/_/g, '')));
  if (ts.isPrefixUnaryExpression(e) && e.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(e.operand)) return doubleTasiyamaz(e.operand);
  if (ts.isPropertyAccessExpression(e) && YER_TUTUCU.has(e.getText())) return true;
  if (ts.isArrayLiteralExpression(e)) return e.elements.every((x) => !ts.isSpreadElement(x) && doubleTasiyamaz(x));
  if (ts.isObjectLiteralExpression(e)) return e.properties.every((p) => ts.isPropertyAssignment(p) && doubleTasiyamaz(p.initializer));
  return false;
}

/** Tek ifadeyi ayrıştırıp sınar (nöbetin kendi kendini sınaması). */
function ifadeDoubleTasiyamaz(kaynak) {
  const sf = ts.createSourceFile('x.ts', `const x = ${kaynak};`, ts.ScriptTarget.ESNext, true);
  return doubleTasiyamaz(sf.statements[0].declarationList.declarations[0].initializer);
}

function tara(kok, sutunlar) {
  const tablolar = Object.keys(sutunlar);
  const sutunAdlari = new Set(Object.values(sutunlar).flat());

  /** `SkStrikeUncheckedCreateInput` → `SkStrike`; en uzun önek kazanır. */
  const girdiTablosu = (ad) => {
    if (!/(Create|Update)\w*Input$/.test(ad)) return null;
    return tablolar.filter((m) => ad.startsWith(m)).sort((a, b) => b.length - a.length)[0] || null;
  };
  const kapsayanTipAdi = (d) => {
    for (let n = d; n; n = n.parent) if (ts.isTypeAliasDeclaration(n) || ts.isInterfaceDeclaration(n)) return n.name.text;
    return null;
  };

  const cfg = ts.readConfigFile(path.join(kok, 'tsconfig.json'), ts.sys.readFile);
  const parsed = ts.parseJsonConfigFileContent(cfg.config, ts.sys, kok);
  const program = ts.createProgram(parsed.fileNames, { ...parsed.options, noEmit: true, incremental: false });
  const checker = program.getTypeChecker();

  /** Bağlamsal tipteki `sutun` hangi listedeki tablonun Prisma yazım girdisinden. */
  const prismaGirdisi = (tip, sutun) => {
    for (const p of tip.isUnion() ? tip.types : [tip]) {
      const oz = checker.getPropertyOfType(p, sutun);
      for (const d of (oz && oz.declarations) || []) {
        if (!d.getSourceFile().fileName.includes('.prisma')) continue;
        const ad = kapsayanTipAdi(d);
        const t = ad ? girdiTablosu(ad) : null;
        if (t && sutunlar[t].includes(sutun)) return t;
      }
    }
    return null;
  };

  const ihlaller = [];
  const gorulen = [];
  let dosya = 0;
  const yer = (n) => {
    const sf = n.getSourceFile();
    return `${path.relative(kok, sf.fileName)}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
  };
  const COMPLETIONS = (ts.ContextFlags && ts.ContextFlags.Completions) || 4;
  const baglam = (n) => checker.getContextualType(n, COMPLETIONS) || checker.getContextualType(n);
  const kaynakMi = (d) => path.resolve(d.getSourceFile().fileName).startsWith(srcKoku);
  const srcKoku = path.join(kok, 'src') + path.sep;
  const YUK = new Set(['data', 'create', 'update']);
  /** Literal olmayan Prisma yükü: tipindeki listedeki sütunların kaynak atamalarını sına. */
  const yukuSina = (ifade, tip) => {
    const yt = checker.getTypeAtLocation(ifade);
    for (const parca of yt.isUnion() ? yt.types : [yt]) {
      for (const s of sutunAdlari) {
        const oz = checker.getPropertyOfType(parca, s);
        if (!oz) continue;
        const t = prismaGirdisi(tip, s);
        if (!t) continue;
        const kaynaklar = (oz.declarations || []).filter((d) => kaynakMi(d) && (ts.isPropertyAssignment(d) || ts.isShorthandPropertyAssignment(d)));
        if (kaynaklar.length === 0) {
          // Tipi doğrudan Prisma girdisi olan değer (ör. `: Prisma.XCreateInput` dönen fonksiyon) — literali kendi yerinde sınanır.
          if ((oz.declarations || []).every((d) => d.getSourceFile().fileName.includes('.prisma'))) continue;
          ihlaller.push({ yer: yer(ifade), tablo: t, sutun: s, metin: `kaynağı çözülemedi: ${ifade.getText().slice(0, 100)}` });
        }
        for (const d of kaynaklar) {
          gorulen.push({ yer: yer(d), tablo: t, sutun: s });
          if (!ts.isPropertyAssignment(d) || !doubleTasiyamaz(d.initializer)) ihlaller.push({ yer: yer(d), tablo: t, sutun: s, metin: d.getText().slice(0, 120) });
        }
      }
    }
  };
  for (const sf of program.getSourceFiles()) {
    if (sf.isDeclarationFile || !path.resolve(sf.fileName).startsWith(srcKoku)) continue;
    dosya++;
    const gez = (n) => {
      if (ts.isPropertyAssignment(n) && YUK.has(n.name.getText()) && !ts.isObjectLiteralExpression(n.initializer) && !ts.isArrayLiteralExpression(n.initializer)) {
        const tip = baglam(n.initializer);
        if (tip) yukuSina(n.initializer, tip);
      }
      if (ts.isObjectLiteralExpression(n)) {
        const tip = baglam(n);
        if (tip) {
          const props = n.properties;
          props.forEach((p, i) => {
            if (ts.isSpreadAssignment(p)) {
              const yt = checker.getTypeAtLocation(p.expression);
              for (const s of sutunAdlari) {
                if (!checker.getPropertyOfType(yt, s)) continue;
                const t = prismaGirdisi(tip, s);
                if (!t) continue;
                const sonra = props.slice(i + 1).some((q) => (ts.isPropertyAssignment(q) || ts.isShorthandPropertyAssignment(q)) && q.name.getText() === s);
                if (!sonra) ihlaller.push({ yer: yer(p), tablo: t, sutun: s, metin: p.getText().slice(0, 120) });
              }
              return;
            }
            if (!(ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p))) return;
            const ad = p.name.getText().replace(/^['"]|['"]$/g, '');
            if (!sutunAdlari.has(ad)) return;
            const t = prismaGirdisi(tip, ad);
            if (!t) return;
            gorulen.push({ yer: yer(p), tablo: t, sutun: ad });
            const deger = ts.isPropertyAssignment(p) ? p.initializer : null;
            if (!deger || !doubleTasiyamaz(deger)) ihlaller.push({ yer: yer(p), tablo: t, sutun: ad, metin: p.getText().slice(0, 120) });
          });
        }
      }
      ts.forEachChild(n, gez);
    };
    gez(sf);
  }
  return { ihlaller, gorulen, dosya };
}

module.exports = { doubleTasiyamaz, ifadeDoubleTasiyamaz, tara };

if (require.main === module) {
  const kok = path.resolve(__dirname, '../..');
  const sutunlar = JSON.parse(process.argv[2]);
  process.stdout.write(JSON.stringify(tara(kok, sutunlar)));
}
