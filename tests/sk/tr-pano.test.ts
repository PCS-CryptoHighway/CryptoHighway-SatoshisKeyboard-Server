/**
 * TR "TAHTA" ROL NÖBETİ — Türkçe dizede "tahta" yalnız oyun alanı rolünde
 * (DERSLER KARAR 59 n + 59 o · Server, 2026-10-08 `sk-tr-pano`)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * KARAR 59 (n): leaderboard / sıralama "board" = **tablo** (liderlik tablosu);
 * canlı panel (sinyal panosu, görev panosu, günün operasyonları listesi) =
 * **pano**; oyun alanı (Clash, Merge Fall, BTC Fall) = **tahta**; order book =
 * **emir defteri**. (o): anahtar ve kod adları KALIR (`terminal.tahta.*`,
 * `TAHTADA_DEGILSIN`, `odul-tahtasi`, av-defteri `TAHTA` kimliği).
 *
 * `tr-tablo-lansman` (Blok 61) yalnız EN eşi olan TR'yi taradı ve Daily
 * Challenge'ı "59 n kapsamı dışı" diye bıraktı. Rol ölçüldü (10-08): iOS
 * `DailyChallengeView` bugünün değiştiricisini ve BU HAFTA rayını çizer,
 * ekranda sıralama YOK (leader/rank 0); EN "the lightest purse on the board" ·
 * "the longest target on the board" · "The board pays exactly what it says" ·
 * "Same board for everyone" haftanın hedef + kese listesini anar = görev
 * panosu / günün operasyonları listesi → **pano**.
 *
 *  P1 TAM TARAMA — `src` altındaki her TS dize değeri (AST; yorum, özellik
 *     adı, modül yolu ve boşluksuz kimlik HARİÇ) + `src/content` altındaki her
 *     JSON DEĞERİ (anahtar hariç): "tahta" geçen her dize ya oyun alanı
 *     istisnasıdır (`ISTISNA`, adıyla) ya kırmızıdır. EN eşi olmayan iç not
 *     alanları (`rol`, `kanal`, `sebep`, `olgu` …) DAHİL.
 *  P2 DAILY — EN açıklaması "board" diyen her değiştiricinin TR'si "pano"
 *     der, "tahta" demez.
 *  P3 ÇAPA — karar sözleri yerinde: deneme defteri "yenilgi tablosu", Daily
 *     "Pano tam yazdığını öder".
 *  P4 VAKUM + İSTİSNA CANLI — taranan dize sayısı tabanın altına düşmez; her
 *     istisna hâlâ tam bir canlı dizeyle eşleşir (ölü satır kırmızı).
 *
 * Karşılaştırma `toLocaleLowerCase('tr')` (JS `/i` I/ı katlamaz).
 * Saf test: veritabanı ve Redis yok.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';
import * as ts from 'typescript';
import { DAILY_CHALLENGE_MODIFIERS } from '../../src/features/daily-challenge/daily-challenge.config';

const KOK = join(__dirname, '../..');
const SRC = join(KOK, 'src');

const trKucuk = (s: string) => s.toLocaleLowerCase('tr');
const TAHTA = /tahta/;
/** Boşluksuz kimlik / kod / yol: `TAHTA`, `bos-tahta`, `./odul-tahtasi`. */
const KIMLIK = /^[A-Za-z0-9_./:-]+$/;

/** (dosya, dize parçası) → KARAR. Eklemek karardır. */
const ISTISNA: { dosya: string; parca: string; neden: string }[] = [
  {
    dosya: 'src/content/sk/info-tr/btcfall.icerik.tr.json',
    parca: 'sunucu tahtayı değil hamleleri denetler',
    neden: '59 n — oyun alanı (BTC Fall kutusu) tahta kalır',
  },
  {
    dosya: 'src/content/sk/info-tr/btcfall.icerik.tr.json',
    parca: 'tahtanda olduğunu değil',
    neden: '59 n — oyun alanı (BTC Fall kutusu) tahta kalır',
  },
  {
    dosya: 'src/features/configuration/feature-flag.service.ts',
    parca: 'Tahta tohum + hamlelerle sunucuda tam replay',
    neden: '59 n — oyun alanı (Merge Fall ızgarası) tahta kalır',
  },
  {
    dosya: 'src/seed/content-translation.seed.ts',
    parca: 'Tahtadan eşya siler.',
    neden: '59 n — oyun alanı (ITM_009 EN "Removes items from the board." — LFA sahası) tahta kalır; onay 32 eki: item → eşya (KARAR 94)',
  },
  {
    dosya: 'src/content/duzen-defteri/duzen-defteri.icerik.ts',
    parca: 'İKİNCİ tahta gerçek',
    neden:
      'yuva takımı (iOS crypto yuvaları, `equipCryptoItem`) — 59 n\'in dört rolünden hiçbiri; ' +
      'iç kanıt notu, oyuncuya gitmez; rolü kesinleşmeden söz değişmez (orkestraya raporlandı)',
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
const TAHTALI = DIZELER.filter((d) => !KIMLIK.test(d.metin.trim()) && TAHTA.test(trKucuk(d.metin)));
const istisnaMi = (d: Dize) => ISTISNA.some((i) => i.dosya === d.dosya && d.metin.includes(i.parca));

describe('TR "tahta" yalnız oyun alanı rolünde (KARAR 59 n)', () => {
  it('P1 tam tarama: istisna dışında TR dizede "tahta" yok', () => {
    const ihlal = TAHTALI.filter((d) => !istisnaMi(d)).map(
      (d) => `${d.dosya}${d.satir ? ':' + d.satir : ''} ${d.metin.slice(0, 100)}`,
    );
    expect(ihlal).toEqual([]);
  });

  it('P2 Daily Challenge: EN "board" → TR "pano" (görev panosu rolü)', () => {
    const board = DAILY_CHALLENGE_MODIFIERS.filter((m) => /\bboard\b/i.test(m.description));
    expect(board.length).toBeGreaterThanOrEqual(4);
    const ihlal = board
      .map((m) => ({ id: m.id, tr: trKucuk((m as unknown as { tr: { description: string } }).tr.description) }))
      .filter((m) => !/pano/.test(m.tr) || TAHTA.test(m.tr))
      .map((m) => `${m.id}: ${m.tr}`);
    expect(ihlal).toEqual([]);
  });

  it('P3 çapa: karar sözleri yerinde', () => {
    const metin = (dosya: string) => DIZELER.filter((d) => d.dosya === dosya).map((d) => d.metin);
    expect(metin('src/content/deneme-ve-dusus-defteri/deneme-ve-dusus-defteri.icerik.ts').join('\n')).toContain(
      'herkese açık yenilgi tablosu',
    );
    expect(metin('src/features/daily-challenge/daily-challenge.config.ts')).toContain(
      'Ne üstünlük ne ceza. Pano tam yazdığını öder.',
    );
  });

  it('P4 vakum + istisna canlı', () => {
    // Ölçüm 10-08 (c87231b6): ~60 bin dize; taban bilerek aşağıda.
    expect(DIZELER.length).toBeGreaterThan(40000);
    const olu = ISTISNA.filter((i) => !TAHTALI.some((d) => d.dosya === i.dosya && d.metin.includes(i.parca))).map(
      (i) => `${i.dosya} "${i.parca}"`,
    );
    expect(olu).toEqual([]);
  });
});
