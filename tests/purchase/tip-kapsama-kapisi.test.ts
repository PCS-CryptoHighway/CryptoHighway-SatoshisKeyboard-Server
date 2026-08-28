/**
 * SATIN ALMA TİPİ SESSİZCE DOĞABİLİR Mİ? (#244 + #247, 2026-08-29)
 *
 * ═══ KAPATTIĞI KUSUR — ve o kusur BU DEPODA YAŞANDI ═════════════════════
 * `PurchaseType` bir Prisma enum'ıdır ama satın alma yolu onu DÖRT ayrı
 * yerde tekrarlıyordu: HTTP union'ı · komut union'ı · `TransactionPayload` ·
 * teslim zincirinin `if/else` dalları. Tek gerçek, dört kayıt — ve
 * ayrıştıkları gün hiçbir şey konuşmuyordu.
 *
 * Ayrıştılar: PACK komut şemasında, serviste ve istemcide baştan sona
 * yazılmışken HTTP union'ına eklenmemişti; her paket isteği doğrulayıcıda
 * ölüyordu (`purchase.schema.ts § packRequestSchema` yorumu o olayın kendi
 * kaydı). O kusur bir kez YORUMLA kapatıldı — ve yorum bir mekanizma
 * değildir ([[feedback_hatirlamak_mekanizma_degil]]).
 *
 * ═══ ÜÇ KATMANLI KAPI — ve HANGİSİ NEYİ ÇİVİLER ═════════════════════════
 * (1) DERLEYİCİ · `satisfies Record<PurchaseType, …>` — eksik anahtar bir
 *     test kırmızısı değil, TS1360/TS2322 DERLEME HATASI. Kapatılamaz,
 *     atlanamaz, unutulamaz. Dört mutasyonla kanıtlı (aşağıdaki 🧪 bloğu).
 * (2) DAVRANIŞ · şema her tipi gerçekten KABUL ediyor mu — harita dolu olup
 *     şeması yanlış alan isteyen bir tip "kapsanmış" görünürdü.
 * (3) KAPSAMA · her tip için gerçek `POST /purchases` süren bir test VAR mı.
 *     (1) ve (2) girişi çiviler; TESLİMİN gerçekten olduğunu yalnız gerçek
 *     rotadan geçen bir test söyler ([[feedback_var_olmak_anlamli_degil]]:
 *     alanın VAR olması değerinin ANLAMLI olduğunu kanıtlamaz).
 *
 * ⚠ Bu dosya (3)'ün VARLIĞINI ölçer, doğruluğunu değil — doğruluk
 *   `purchase.test.ts` · `item-purchase.test.ts` · `pack-purchase.test.ts`
 *   davranış testlerinde yaşar. Bu bir bağlanma nöbetidir, komşusu
 *   `guard-gates-are-called.test.ts` ile aynı sınıf.
 */
import fs from 'fs';
import path from 'path';
import { PurchaseType } from '@prisma/client';
import { REQUEST_SHAPES, COMMAND_SHAPES, createPurchaseRequestSchema } from '../../src/features/purchase/purchase.schema';

const TEST_DIZINI = path.join(process.cwd(), 'tests', 'purchase');
const BU_DOSYA = 'tip-kapsama-kapisi.test.ts';

/**
 * Yorumları söker — `// type: 'PACK',` bir FIXTURE DEĞİLDİR.
 * (Depoda kanıtlanmış ayıklayıcı; `yuzey-union-kapsami.test.ts` ve
 * `guard-gates-are-called.test.ts` ile birebir aynı — iki nöbetin aynı metni
 * farklı görmesi tek başına bir kusur olurdu.)
 */
function koduAyikla(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      if (i < 0) return l;
      const once = l.slice(0, i);
      return (once.match(/"/g) ?? []).length % 2 === 1 ? l : once;
    })
    .join('\n');
}

interface TestDosyasi {
  ad: string;
  ham: string;
}

/**
 * Gerçek `POST /purchases` süren dosyalarda hangi tipler GÖNDERİLİYOR.
 *
 * ⚠ Desen VİRGÜL ister (`type: 'ITEM',`) — çünkü `type: 'ITEM' | 'TOPUP';`
 * bir TİP TANIMIDIR, bir fixture değil. Virgülsüz eşleşme kabul edilseydi
 * nöbet, gerçek testi olmayan bir tipi "kapsanmış" sayardı: yanlış POZİTİF,
 * yani nöbetin en pahalı kusuru ([[feedback_vakum_basari]]).
 */
function gonderilenTipler(dosyalar: TestDosyasi[]): Map<string, string[]> {
  const harita = new Map<string, string[]>();
  for (const d of dosyalar) {
    const kod = koduAyikla(d.ham);
    if (!/\.post\(\s*['"]\/purchases['"]\s*\)/.test(kod)) continue; // rota sürmüyor
    const bulunan = [
      ...kod.matchAll(/\btype:\s*(?:'([A-Z_]+)'|"([A-Z_]+)"|PurchaseType\.([A-Z_]+))\s*,/g),
    ].map(m => m[1] ?? m[2] ?? m[3]);
    for (const t of new Set(bulunan)) {
      harita.set(t, [...(harita.get(t) ?? []), d.ad]);
    }
  }
  return harita;
}

const testDosyalari: TestDosyasi[] = fs
  .readdirSync(TEST_DIZINI)
  .filter(f => f.endsWith('.test.ts') && f !== BU_DOSYA)
  .map(f => ({ ad: f, ham: fs.readFileSync(path.join(TEST_DIZINI, f), 'utf-8') }));

const TUM_TIPLER = Object.values(PurchaseType);

/** Her tip için şemanın kabul etmesi gereken en küçük geçerli gövde. */
const GECERLI_GOVDE: Record<PurchaseType, Record<string, unknown>> = {
  [PurchaseType.ITEM]: { provider: 'APPLE', receipt: 'r', type: 'ITEM', caravanItemId: 'c1' },
  [PurchaseType.TOPUP]: { provider: 'APPLE', receipt: 'r', type: 'TOPUP', topupId: 't1' },
  [PurchaseType.PACK]: { provider: 'APPLE', receipt: 'r', type: 'PACK', packProductId: 'p1' },
};

describe('Tip haritaları kaynağın (Prisma enum) ne İLERİSİNDE ne GERİSİNDE', () => {
  it('🔴 VAKUM KORUMASI: enum ve haritalar gerçekten okundu', () => {
    // "Hiç tip yok" ile "import bozuk" AYNI ŞEKLE sahiptir: boş küme boş
    // kümeye eşittir ve küme-eşitliği testi SESSİZCE yeşil kalırdı.
    expect(TUM_TIPLER.length).toBeGreaterThanOrEqual(3);
    expect(TUM_TIPLER).toEqual(expect.arrayContaining(['ITEM', 'TOPUP', 'PACK']));
    expect(Object.keys(REQUEST_SHAPES).length).toBeGreaterThanOrEqual(3);
    expect(Object.keys(COMMAND_SHAPES).length).toBeGreaterThanOrEqual(3);
  });

  it('REQUEST_SHAPES ↔ PurchaseType küme eşitliği', () => {
    expect(Object.keys(REQUEST_SHAPES).sort()).toEqual([...TUM_TIPLER].sort());
  });

  it('COMMAND_SHAPES ↔ PurchaseType küme eşitliği — ikiz de aynı kaynaktan', () => {
    expect(Object.keys(COMMAND_SHAPES).sort()).toEqual([...TUM_TIPLER].sort());
  });
});

describe('Şema her tipi GERÇEKTEN kabul ediyor — harita dolu olması yetmez', () => {
  it.each(TUM_TIPLER)('%s gövdesi HTTP union\'ından geçer', tip => {
    const sonuc = createPurchaseRequestSchema.safeParse({ body: GECERLI_GOVDE[tip] });
    expect({
      tip,
      basarili: sonuc.success,
      hata: sonuc.success ? null : sonuc.error.issues.map(i => `${i.path.join('.')}: ${i.message}`),
      neden:
        'Harita bir tipi taşıyıp şeması istemcinin göndermediği bir alan isteseydi ' +
        'tip "kapsanmış" görünür, istek yine doğrulayıcıda ölürdü — PACK\'te tam olarak bu yaşandı.',
    }).toMatchObject({ basarili: true });
  });

  it('tanınmayan bir tip REDDEDİLİR — union açık uçlu değil', () => {
    const sonuc = createPurchaseRequestSchema.safeParse({
      body: { provider: 'APPLE', receipt: 'r', type: 'SUBSCRIPTION_YOK', foo: 1 },
    });
    expect(sonuc.success).toBe(false);
  });
});

describe('Her PurchaseType gerçek rotadan SÜRÜLÜYOR (#247)', () => {
  const harita = gonderilenTipler(testDosyalari);

  it('🔴 VAKUM KORUMASI: tarama koştu ve rota süren dosyaları buldu', () => {
    // Bozuk regex ile "her tip kapsanmış" AYNI ŞEKLE sahip olamaz (eksik
    // listesi dolar), ama tarama HİÇ dosya okumadıysa da aynı olur.
    expect(testDosyalari.length).toBeGreaterThanOrEqual(10);
    expect(harita.size).toBeGreaterThanOrEqual(1);
  });

  it('her tip için gerçek POST /purchases süren en az bir test var', () => {
    const eksik = TUM_TIPLER.filter(t => !harita.has(t));
    expect({
      kapsanan: Object.fromEntries(harita),
      eksik,
      neden:
        'Yeni bir PurchaseType eklendiğinde test paketi SESSİZ kalmamalı. ' +
        'Derleyici kapısı girişi çiviler; teslimin gerçekten olduğunu yalnız ' +
        'gerçek rotadan geçen bir test söyler.',
    }).toMatchObject({ eksik: [] });
  });

  // ═══ 🧪 MUTASYONLAR — metin-üstü, HER KOŞUDA tekrar eden iddia ═════════
  // (src diskte mutasyona uğratılmaz: bu depoda paralel ajanlar aynı ağaca
  //  yazıyor ve geçici bir src mutasyonu başkasının yazdığını ezebilir.
  //  Metin-üstü mutasyon aynı özelliği kanıtlar ve KALICIDIR — emsal:
  //  `yuzey-union-kapsami.test.ts`.)

  it('MUTASYON: bir tipin fixture\'ı silinirse nöbet KIRMIZI', () => {
    const mutantlar = testDosyalari.map(d => ({
      ...d,
      ham: d.ham.replace(/\btype:\s*'PACK'\s*,/g, "type: 'ITEM',"),
    }));
    const degisen = mutantlar.filter((m, i) => m.ham !== testDosyalari[i].ham);
    expect(degisen.length).toBeGreaterThan(0); // mutasyon GERÇEKTEN uygulandı mı

    const mHarita = gonderilenTipler(mutantlar);
    expect(mHarita.has('PACK')).toBe(false); // ← bugünkü "eksik: []" iddiası DÜŞER
  });

  it('MUTASYON: fixture rotayı sürmeyen bir dosyaya taşınırsa da KIRMIZI', () => {
    // Bir tip yalnız birim testinde geçiyorsa "kapsanmış" sayılmamalı:
    // şemayı çağırmak rotayı sürmek değildir.
    const mutantlar = testDosyalari.map(d => ({
      ...d,
      ham: d.ham.replace(/\.post\(\s*'\/purchases'\s*\)/g, ".post('/baska-uc')"),
    }));
    expect(mutantlar.some((m, i) => m.ham !== testDosyalari[i].ham)).toBe(true);

    const mHarita = gonderilenTipler(mutantlar);
    expect(mHarita.size).toBe(0); // hiçbir tip artık rotadan sürülmüyor
  });

  it('MUTASYON: TİP TANIMI fixture sanılmaz (yanlış pozitif kapısı)', () => {
    // `type: 'ITEM' | 'TOPUP';` bir tip tanımıdır. Virgül şartı olmasaydı
    // nöbet, gerçek testi olmayan bir tipi kapsanmış sayardı.
    const sahte: TestDosyasi[] = [
      {
        ad: 'sahte.test.ts',
        ham: "request(app).post('/purchases');\ninterface X { type: 'ZZTEST' | 'ITEM'; }\n",
      },
    ];
    const mHarita = gonderilenTipler(sahte);
    expect(mHarita.has('ZZTEST')).toBe(false);
  });

  it('MUTASYON: YORUMDAKİ fixture sayılmaz', () => {
    const sahte: TestDosyasi[] = [
      {
        ad: 'sahte2.test.ts',
        ham: "request(app).post('/purchases');\n// type: 'ZZTEST',\n/* type: 'ZZTEST2', */\n",
      },
    ];
    const mHarita = gonderilenTipler(sahte);
    expect(mHarita.has('ZZTEST')).toBe(false);
    expect(mHarita.has('ZZTEST2')).toBe(false);
  });
});
