/**
 * KANCA TAVANI NÖBETİ — "sıfırlayan kanca kendi tavanını İLAN EDER" (2026-09-09)
 *
 * ═══ NEYİ KORUYOR ═════════════════════════════════════════════════════════
 * `tests/faz1/offer-rail.test.ts` haftalardır 22/22 kırmızıydı ve tek bir
 * ürün kusuru YOKTU. Sebep: kanca `resetDatabase()` çağırıyor ama kendi
 * zaman tavanını İLAN ETMİYORDU, dolayısıyla `jest.config.js` →
 * `testTimeout: 15000` devreye giriyordu.
 *
 * Ölçüm (bu makine, yerel Postgres 16, `chw-test-kusak0` — BOŞ ve REKABETSİZ):
 *   · 144 tabloluk tam TRUNCATE = 6,58 sn · 3,22 sn · 3,72 sn (üç koşum)
 *   · aynı TRUNCATE, başka ajan eşzamanlı sıfırlarken = 24,9 sn (pg_stat_activity)
 * Yani sıfırlayıcının REKABETSİZ maliyeti bile 15 sn tavanın beşte biri ile
 * yarısı arasında; tek bir çarpışma tavanı aşmaya yetiyor.
 *
 * Ve aşınca ne oluyor: sıfırlayıcı kendi tasarlanmış teşhis cümlesini
 * (`[reset] YARIŞ: … kilit alamadı`) BASAMADAN jest tarafından öldürülüyor.
 * Ölçüldü — kırmızı koşumda `deneme=1|2|3` damgalarının ÜÇÜ de basıldı,
 * teşhis cümlesi **0 kez** basıldı (`grep -c` = 0). Geriye 22 kez tekrarlanan
 * "Exceeded timeout of 15000 ms for a hook" kalıyor; "süit hiç koşmadı" ile
 * "22 test kırıldı" AYNI kılığa giriyor. Kapı kendi kanıtını imha ediyor
 * ([[feedback_kapi_kanit_imha]]).
 *
 * ═══ ÜÇ YASA ══════════════════════════════════════════════════════════════
 *  Y1 CIRCIR — Tavansız sıfırlama kancası sayısı yalnız AZALABİLİR. Bugünün
 *     ölçülen tabanı 18. Bu bir HEDEF değil GERİ GİDİŞ ALARMI: yeni bir süit
 *     tavansız doğarsa kapı kırılır. (Kapsam elle yazılmaz, DESENDEN türetilir
 *     — [[feedback_hatirlamak_mekanizma_degil]].)
 *  Y2 ÇİVİ — `tests/faz1/offer-rail.test.ts`in sıfırlayan HER kancası açık bir
 *     tavan taşır ve o tavan deponun ölçülen tabanı olan 60_000'in altına
 *     düşemez; ayrıca jest'in genel `testTimeout`undan KESİN BÜYÜK olmalıdır —
 *     eşit bir tavan süs olurdu, hiçbir şey değiştirmezdi.
 *  Y3 DEDEKTÖR KÖR DEĞİL — Sayım bir metin taraması değil ROL sınıflamasıdır
 *     ([[feedback_varlik_sorgusu_kordur]]): dedektör TS sözdizim ağacında
 *     yürür. Bu yasa dedektörün kendisini dört uydurma kaynakla sınar —
 *     yorumdaki çağrıyı saymaz ([[feedback_yorum_kodu_taklit_eder]]), gömülü
 *     çağrıyı kaçırmaz, sayı OLMAYAN ikinci argümanı tavan saymaz — ve gerçek
 *     nüfusun boş olmadığını doğrular ki cırcır `all([])` vakumuna düşmesin
 *     ([[feedback_vakum_basari]]).
 *
 * ═══ MUTASYON REÇETESİ (kanıt; her biri KENDİ yasasını kırar) ═════════════
 *  M1 offer-rail'in `}, 60_000)` tavanı silinir → Y2 kırmızı + Y1 kırmızı (18→19)
 *  M2 offer-rail'in tavanı `}, 15_000)` yapılır → YALNIZ Y2 kırmızı (Y1 yeşil:
 *     sayı değişmez; "tavan var" ≠ "tavan anlamlı")
 *  M3 dedektörden `ts.isNumericLiteral` denetimi kalkar → YALNIZ Y3 kırmızı
 *     (sayı olmayan ikinci argüman tavan sanılır)
 *  KONTROL zararsız yorum satırı eklenir → üçü de YEŞİL
 *
 * ⚠ KAPSAM: bu nöbet hiçbir ÜRÜN iddiasını gevşetmez. Tek söylediği, kurulum
 * kancasının kendine ne kadar süre tanıdığıdır. Teklif rayının 22 testinin
 * hiçbirine dokunmaz.
 */
import * as fs from 'fs';
import * as path from 'path';
import * as ts from 'typescript';

/** Sıfırlama yapan çağrıların adları — rol budur, metin değil. */
const SIFIRLAYICI = new Set(['resetDatabase', 'resetTestDatabase', 'prepareTestDatabaseLight']);
const KANCA = new Set(['beforeAll', 'beforeEach']);

/** Ölçülen taban: bugün tavansız kalan sıfırlama kancası sayısı. Yalnız DÜŞEBİLİR. */
// 2026-09-11: 18 → 16. Dal 4 yeni sıfırlayıcı kanca doğurmuştu (misafir-duvarı ·
// ödeyen-paydası · dojo-merdiven · ölü-slug), dördü de tavanını ilan etti; cırcır
// yalnız düşer, düşünce aynı commit'te tabana işlenir.
const CIRCIR_TABANI = 16;
/** Deponun ölçülen tavan tabanı: ilan eden 173 kancanın hepsi ≥ 60_000 (45·60k, 29·90k, 74·120k, 25·180k). */
const EN_DUSUK_TAVAN = 60_000;
/** Cırcırın vakuma düşmediğini kanıtlayan alt sınır (bugün ölçülen nüfus 191 kanca). */
const EN_AZ_NUFUS = 150;

const TESTS_KOK = path.resolve(__dirname, '..');
const CIVILI_DOSYA = 'faz1/offer-rail.test.ts';

export type KancaBulgusu = { kanca: string; tavan: number | null; satir: number };

/**
 * Y3 — ROL SINIFLAYICI. Bir dosyadaki `beforeAll`/`beforeEach` çağrılarından
 * gövdesinde SIFIRLAYICI bir çağrı GEÇENLERİ bulur ve her biri için ilan
 * edilmiş sayısal tavanı döndürür (yoksa null).
 *
 * Neden AST: `grep 'resetDatabase'` bir YORUM satırını da, bir `import`u da,
 * bir dize sabitini de sayar. Burada yalnız gerçek bir CallExpression sayılır
 * ve yalnız kancanın GÖVDESİNDE arandığı için dosyanın başındaki `import`
 * satırı hiçbir kancayı işaretlemez.
 */
export const kancalariBul = (kaynak: string, dosyaAdi = 'x.ts'): KancaBulgusu[] => {
  const src = ts.createSourceFile(dosyaAdi, kaynak, ts.ScriptTarget.ES2020, true);
  const bulgular: KancaBulgusu[] = [];

  const sifirlayiciIceriyorMu = (dugum: ts.Node): boolean => {
    let bulundu = false;
    const gez = (n: ts.Node): void => {
      if (bulundu) return;
      if (ts.isCallExpression(n)) {
        const ad = ts.isIdentifier(n.expression)
          ? n.expression.text
          : ts.isPropertyAccessExpression(n.expression)
            ? n.expression.name.text
            : '';
        if (SIFIRLAYICI.has(ad)) {
          bulundu = true;
          return;
        }
      }
      ts.forEachChild(n, gez);
    };
    gez(dugum);
    return bulundu;
  };

  const yuru = (n: ts.Node): void => {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && KANCA.has(n.expression.text)) {
      const govde = n.arguments[0];
      if (govde && sifirlayiciIceriyorMu(govde)) {
        const ikinci = n.arguments[1];
        // M3 ÇİVİSİ: yalnız SAYI SABİTİ bir tavandır. `beforeAll(fn, undefined)`
        // ya da `beforeAll(fn, SURE)` ilan DEĞİLDİR — okunamayan tavan tavan değildir.
        const tavan = ikinci && ts.isNumericLiteral(ikinci) ? Number(ikinci.text) : null;
        bulgular.push({
          kanca: n.expression.text,
          tavan,
          satir: src.getLineAndCharacterOfPosition(n.getStart()).line + 1,
        });
      }
    }
    ts.forEachChild(n, yuru);
  };

  yuru(src);
  return bulgular;
};

const testDosyalari = (dizin: string): string[] => {
  const cikti: string[] = [];
  for (const giris of fs.readdirSync(dizin, { withFileTypes: true })) {
    const tamYol = path.join(dizin, giris.name);
    if (giris.isDirectory()) cikti.push(...testDosyalari(tamYol));
    else if (giris.name.endsWith('.test.ts')) cikti.push(tamYol);
  }
  return cikti;
};

type DosyaBulgusu = { dosya: string; kancalar: KancaBulgusu[] };

const tumBulgular = (): DosyaBulgusu[] => {
  const cikti: DosyaBulgusu[] = [];
  for (const tamYol of testDosyalari(TESTS_KOK)) {
    const kancalar = kancalariBul(fs.readFileSync(tamYol, 'utf8'), tamYol);
    if (kancalar.length) cikti.push({ dosya: path.relative(TESTS_KOK, tamYol), kancalar });
  }
  return cikti;
};

const jestTavani = (): number => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires, global-require
  const cfg = require('../../jest.config.js') as { testTimeout?: number };
  return Number(cfg.testTimeout);
};

describe('kanca tavanı — sıfırlayan kanca kendi süresini İLAN EDER', () => {
  it('🔴 Y1 CIRCIR: tavansız sıfırlama kancası sayısı tabanı AŞAMAZ (yalnız düşebilir)', () => {
    const bulgular = tumBulgular();
    const tumKancalar = bulgular.flatMap((b) => b.kancalar);

    // Vakum kapısı: nüfus gerçekten var mı? (boş liste her iddiayı doğrular)
    expect(tumKancalar.length).toBeGreaterThanOrEqual(EN_AZ_NUFUS);

    const tavansiz = bulgular
      .flatMap((b) => b.kancalar.filter((k) => k.tavan === null).map((k) => `${b.dosya}:${k.satir} (${k.kanca})`))
      .sort();

    if (tavansiz.length > CIRCIR_TABANI) {
      // Sebep SÖYLENİR — sayı tek başına düzeltilemez bir kırmızıdır.
      // eslint-disable-next-line no-console
      console.error(`[kanca-tavani] taban=${CIRCIR_TABANI} şimdi=${tavansiz.length}\n  ${tavansiz.join('\n  ')}`);
    }
    expect(tavansiz.length).toBeLessThanOrEqual(CIRCIR_TABANI);
  });

  it('🔴 Y2 ÇİVİ: offer-rail sıfırlama kancası açık tavan taşır, ≥60_000 ve jest tavanından KESİN büyük', () => {
    const kancalar = kancalariBul(fs.readFileSync(path.join(TESTS_KOK, CIVILI_DOSYA), 'utf8'), CIVILI_DOSYA);

    // Vakum kapısı: dosya gerçekten sıfırlıyor mu? (0 kanca bulunursa iddia boşa döner)
    expect(kancalar.length).toBeGreaterThanOrEqual(1);

    for (const k of kancalar) {
      expect(k.tavan).not.toBeNull();
      expect(k.tavan as number).toBeGreaterThanOrEqual(EN_DUSUK_TAVAN);
      // Eşit tavan SÜS olurdu: jest zaten o kadarını veriyor, hiçbir şey değişmez.
      expect(k.tavan as number).toBeGreaterThan(jestTavani());
    }
  });

  it('🔴 Y3 DEDEKTÖR KÖR DEĞİL: gömülüyü görür, yorumu saymaz, sayı olmayan tavanı reddeder', () => {
    // (a) GÖMÜLÜ ÇAĞRI — çağrı kancanın en üstünde değil, iki blok içinde.
    const gomulu = kancalariBul(`
      beforeAll(async () => {
        if (kosul) {
          try { await resetDatabase(); } catch (e) { throw e; }
        }
      }, 90000);
    `);
    expect(gomulu).toHaveLength(1);
    expect(gomulu[0].tavan).toBe(90000);

    // (b) YORUM KODU TAKLİT EDER — yalnız yorumda geçen çağrı SAYILMAZ.
    const yorumdaki = kancalariBul(`
      beforeAll(async () => {
        // eskiden burada await resetDatabase(); vardı
        /* resetTestDatabase() de denendi */
        await sadeceKurulum();
      });
    `);
    expect(yorumdaki).toHaveLength(0);

    // (c) SAYI OLMAYAN İKİNCİ ARGÜMAN tavan DEĞİLDİR — okunamayan tavan yoktur.
    const sayisiz = kancalariBul(`
      const SURE = 60000;
      beforeAll(async () => { await resetDatabase(); }, SURE);
      beforeEach(async () => { await resetDatabase(); }, undefined);
    `);
    expect(sayisiz).toHaveLength(2);
    expect(sayisiz.every((k) => k.tavan === null)).toBe(true);

    // (d) SIFIRLAMAYAN KANCA hiç sayılmaz — nöbet kapsamı sıfırlayanlardır.
    const alakasiz = kancalariBul(`beforeAll(async () => { await createUser('x'); }, 5000);`);
    expect(alakasiz).toHaveLength(0);
  });
});
