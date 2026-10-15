/**
 * FEDA + VURUŞ ROL NÖBETİ — Server aynası (Blok 276 · iOS Blok 266 · DERSLER KARAR 96 + 98)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * KARAR 96: Quantum Reforge'da yakılan eşit seviyeli eşyanın TR sözü **feda**
 * («kurban» değil). KARAR 98: tap'ın SAYI BİRİMİ TR'de **vuruş** («tık» değil;
 * «tık» ürünün başka yerinde ses taklididir). iOS 266 bu iki sözü kendi
 * yüzeylerine yazdı; iOS ContentPacks Server içerik dosyalarının bayt aynasıdır,
 * yani Server satırı eskide kalırsa iOS aynası kırmızı olur. Bu nöbet Server
 * tarafında sözün geri dönmesini yakalar.
 *
 *  V1 ÇAPA — iki ayna satırı + künye garanti yolu (onay 20 §C #17 «aynı basamakta») bayt bayt: `proving.correction.rate`
 *     (deneme-ve-dusus-defteri `duzeltme.oran`) «feda» · `lfa.rank.above.line`
 *     (paralel-kulvar `USTUNDEKI_INSAN`) «VURUŞ ÖNDE». EN eşleri değişmedi.
 *  V2 FEDA TAM TARAMA — `src` altındaki her TS dize değeri (AST; yorum, özellik
 *     adı, modül yolu, boşluksuz kimlik HARİÇ) + `src/content` altındaki her
 *     JSON değeri: «kurban» (Kurban · KURBAN · kurbanı …) yalnız ISTISNA'da.
 *  V3 VURUŞ TAM TARAMA — aynı küme: «tık» sözcüğü (TIK · Tık …; «tıkla»,
 *     «tıklar» ayrı sözcük, sayılmaz) yalnız ISTISNA'da.
 *  V4 VAKUM + İSTİSNA CANLI — taranan dize sayısı tabanın altına düşmez; her
 *     istisna hâlâ canlı bir dizeyle eşleşir (ölü satır kırmızı: sil).
 *
 * İSTİSNA eklemek karardır (dosya + parça + neden). Hukuki metin (Reader)
 * dokunulmaz, ADIYLA sayılır. Karşılaştırma `toLocaleLowerCase('tr')`.
 * Saf test: veritabanı ve Redis yok.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';
import * as ts from 'typescript';
import { METINLER as DENEME_METINLERI } from '../../src/content/deneme-ve-dusus-defteri/deneme-ve-dusus-defteri.icerik';
import { MESAFE_GRAMERI } from '../../src/content/paralel-kulvar/paralel-kulvar.icerik';
import { MERDIVEN_DILI } from '../../src/features/items/kunye/kunye.katalog';

const KOK = join(__dirname, '../..');
const SRC = join(KOK, 'src');

const trKucuk = (s: string) => s.toLocaleLowerCase('tr');
/** Sözcük başı: önünde harf yok (JS `\b` Türkçe harfi tanımaz). */
const KURBAN = /(?<![\p{L}_])kurban/u;
/** Tam sözcük «tık»: önünde ve ardında harf ya da `_` yok («tıkla», «tıklar» ayrı sözcük;
 *  `ORNEK_TIK_BASI_SAYFA` gibi sabit adı `tr` küçültmesinde «tık» olur, sözcük değildir). */
const TIK = /(?<![\p{L}_])tık(?![\p{L}_])/u;
/** Boşluksuz kimlik / kod / yol. */
const KIMLIK = /^[A-Za-z0-9_./:%$-]+$/;

type Istisna = { dosya: string; parca: string; neden: string };

const FEDA_ISTISNA: Istisna[] = [
  {
    dosya: 'src/features/app/disclaimer.config.ts',
    parca: 'eşit seviye kurban + 5 Boost Scroll',
    neden: 'HUKUKİ — Tam bildirim (Reader metni) dokunulmaz; iOS feda_266_guard ile aynı istisna',
  },
  {
    dosya: 'src/features/user/item/kanit-raflari.katalog.ts',
    parca: 'on eşit-seviye kurban ve sunucuda',
    neden: 'iç not — `gunSayisiGerekce` (ÖLÇÜLEMEDİ gerekçesi), oyuncuya gitmez',
  },
  {
    dosya: 'src/content/deneme-ve-dusus-defteri/deneme-ve-dusus-defteri.icerik.ts',
    parca: 'scroll ya da esit-seviye kurban',
    neden: 'iç not — eksik alanlar bildiriminin `sebep` alanı (ASCII tasarım notu), oyuncuya gitmez',
  },
];

const VURUS_ISTISNA: Istisna[] = [
  {
    dosya: 'src/content/paralel-kulvar/paralel-kulvar.icerik.ts',
    parca: 'ÇİZGİYİ TUTAN SATIRA %d TIK',
    neden:
      '`boards.reward.taps` — EN «TICKS» ayrı sözcük (tik/çentik), DENETIM-ROL-SOZU §A ölçtü, hüküm yok; ' +
      'iOS 266 aynı satırı değiştirmedi (ParallelLanes + pending + içerik JSON aynası)',
  },
  {
    dosya: 'src/content/paralel-kulvar/paralel-kulvar.icerik.ts',
    parca: 'hemen üstündeki GERÇEK oyuncu + çiğ tık farkı',
    neden: 'iç not — kazanım kanalı kaydının `neYapar` alanı (kodun ne yaptığı), oyuncuya gitmez',
  },
];

type Dize = { dosya: string; satir: number; metin: string };

function dosyalar(dizin: string, uzanti: string, cik: string[] = []): string[] {
  for (const ad of readdirSync(dizin)) {
    const yol = join(dizin, ad);
    if (statSync(yol).isDirectory()) dosyalar(yol, uzanti, cik);
    else if (ad.endsWith(uzanti) && !ad.endsWith('.d.ts') && !ad.endsWith('.test.ts')) cik.push(yol);
  }
  return cik;
}

function tsDizeleri(yol: string): Dize[] {
  const kaynak = readFileSync(yol, 'utf-8');
  const sf = ts.createSourceFile(yol, kaynak, ts.ScriptTarget.Latest, true);
  const cik: Dize[] = [];
  const dosya = relative(KOK, yol);
  const ziyaret = (n: ts.Node): void => {
    if (
      ts.isStringLiteral(n) ||
      ts.isNoSubstitutionTemplateLiteral(n) ||
      ts.isTemplateHead(n) ||
      ts.isTemplateMiddle(n) ||
      ts.isTemplateTail(n)
    ) {
      const p = n.parent;
      const ozellikAdi = p && (ts.isPropertyAssignment(p) || ts.isPropertySignature(p)) && p.name === n;
      const modulYolu = p && (ts.isImportDeclaration(p) || ts.isExportDeclaration(p));
      if (!ozellikAdi && !modulYolu) {
        cik.push({ dosya, satir: sf.getLineAndCharacterOfPosition(n.getStart()).line + 1, metin: n.text });
      }
    }
    ts.forEachChild(n, ziyaret);
  };
  ziyaret(sf);
  return cik;
}

function jsonDizeleri(yol: string): Dize[] {
  const dosya = relative(KOK, yol);
  const cik: Dize[] = [];
  const gez = (o: unknown): void => {
    if (typeof o === 'string') cik.push({ dosya, satir: 0, metin: o });
    else if (o && typeof o === 'object') for (const v of Object.values(o)) gez(v);
  };
  gez(JSON.parse(readFileSync(yol, 'utf-8')));
  return cik;
}

const DIZELER: Dize[] = [
  ...dosyalar(SRC, '.ts').flatMap(tsDizeleri),
  ...dosyalar(join(SRC, 'content'), '.json').flatMap(jsonDizeleri),
];
const tara = (desen: RegExp) => DIZELER.filter((d) => !KIMLIK.test(d.metin.trim()) && desen.test(trKucuk(d.metin)));
const KURBANLI = tara(KURBAN);
const TIKLI = tara(TIK);
const istisnaMi = (liste: Istisna[]) => (d: Dize) =>
  liste.some((i) => i.dosya === d.dosya && d.metin.includes(i.parca));
const goster = (d: Dize) => `${d.dosya}${d.satir ? ':' + d.satir : ''} ${d.metin.slice(0, 100)}`;

describe('FEDA + VURUŞ rol sözü — Server aynası (KARAR 96 + 98, Blok 276)', () => {
  it('V1 çapa: proving.correction.rate «feda» bayt bayt, EN değişmedi', () => {
    const m = DENEME_METINLERI.find((x) => x.kimlik === 'duzeltme.oran');
    expect(m?.anahtar).toBe('proving.correction.rate');
    expect(m?.trMetin).toBe(
      "Bu denemeye %%%1$d ile girdin. Aynı parça aynı seviye bir feda ve %2$d boost scroll ile %%100'e ulaşır — önizleme bunu ödemeden önce söyler.",
    );
    expect(m?.enMetin).toBe(
      'You committed at %1$d%%. The same item reaches 100%% with an equal-level sacrifice and %2$d boost scrolls — the preview says so before you pay.',
    );
  });

  it('V1 çapa: künye garanti yolu «aynı basamakta bir feda» bayt bayt (onay 20 §C #17), EN değişmedi', () => {
    expect(MERDIVEN_DILI.garantiTR).toBe('Garantili yol: aynı basamakta bir feda + {boost} Boost Scroll → %100.');
    expect(MERDIVEN_DILI.garantiEN).toBe('Guaranteed path: an equal-rung sacrifice + {boost} Boost Scroll → 100%.');
  });

  it('V1 çapa: lfa.rank.above.line «VURUŞ ÖNDE» bayt bayt, EN değişmedi', () => {
    const g = MESAFE_GRAMERI.find((x) => x.hal === 'USTUNDEKI_INSAN');
    expect(g?.trMetin).toBe('ÜSTÜNDEKİ · %1$@ · %2$d VURUŞ ÖNDE');
    expect(g?.enMetin).toBe('ABOVE YOU · %1$@ · %2$d TAPS AHEAD');
  });

  it('V2 feda tam tarama: istisna dışında «kurban» yok', () => {
    expect(KURBANLI.filter((d) => !istisnaMi(FEDA_ISTISNA)(d)).map(goster)).toEqual([]);
  });

  it('V3 vuruş tam tarama: istisna dışında sayı birimi «tık» yok', () => {
    expect(TIKLI.filter((d) => !istisnaMi(VURUS_ISTISNA)(d)).map(goster)).toEqual([]);
  });

  it('V4 vakum + istisna canlı', () => {
    // Ölçüm 10-15 (999b67dd): ~60 bin dize; taban bilerek aşağıda (tr-pano ile aynı).
    expect(DIZELER.length).toBeGreaterThan(40000);
    const olu = [
      ...FEDA_ISTISNA.filter((i) => !KURBANLI.some((d) => d.dosya === i.dosya && d.metin.includes(i.parca))),
      ...VURUS_ISTISNA.filter((i) => !TIKLI.some((d) => d.dosya === i.dosya && d.metin.includes(i.parca))),
    ].map((i) => `${i.dosya} "${i.parca}"`);
    expect(olu).toEqual([]);
  });
});
