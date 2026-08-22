/**
 * GOLD MERDİVENİ — KUR MONOTONİKLİĞİ NÖBETİ (2026-08-20).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Bu depoda kayıtlı, YAŞANMIŞ bir kusur: orta basamak bir dönem $0,99'dan
 * DAHA KÖTÜ kur veriyordu (ana plan §F2.2 / K6):
 *
 *   gold_tier_1  $0,99 →  1.000 Gold = 1.010 Gold/$
 *   gold_tier2   $4,99 →  5.000 Gold = 1.002 Gold/$   ← beş kez $0,99 almak
 *   gold_tier3   $9,99 → 25.000 Gold = 2.503 Gold/$      DAHA UCUZDU
 *
 * Yani daha çok ödeyen oyuncu daha kötüsünü alıyordu — planın kendi
 * ifadesiyle "orta basamak bugün ÖLÜ SKU". Reader kararıyla düzeltildi
 * (5.000 → 7.500) ve bugün merdiven sağlam: 1.010 → 1.503 → 2.503.
 *
 * 🔴 AMA ONARIM KAPISIZDI. `amount` alanı bir seed dosyasında duruyor;
 * biri onu değiştirse merdiven sessizce tersine döner ve HİÇBİR ŞEY
 * KIRILMAZ. Bu nöbet, ONARILMIŞ bir kusurun geri gelmesini engeller —
 * fiyat/miktar KARARI vermez, Reader'ın verdiği kararı ÇİVİLER.
 *
 * ⚠ YETKİ SINIRI (ana plan §4.10.A): merdivenin BASAMAK DEĞERLERİ ekonomi
 * kararıdır ve skil kapsamı DIŞINDADIR (K1/K6). Bu dosya bir değer önermez;
 * yalnız "üst basamak alt basamaktan kötü olamaz" ilkesini ölçer. İlke
 * ekonomik bir tercih değil, kartın DÜRÜSTLÜĞÜDÜR: "BEST RATE" rozeti ve
 * merdiven düzeni, daha çok ödeyenin daha iyisini aldığını varsayar.
 *
 * ⚠ Doğrulama turunun GEREK-1242 iddiası ("$4,99 bandında birden çok aktif
 * ürün var") ÖLÇÜLDÜ ve **ÇÜRÜDÜ**: o bantta bir Gold paketi, bir başlangıç
 * paketi ve sezon pass'i var — farklı ürün SINIFLARININ aynı fiyatta olması
 * bir kusur değil, satış kararıdır. İddianın işaret ettiği GERÇEK ekonomik
 * kusur (ölü orta basamak) ise zaten onarılmıştı. Kalan tek iş buydu: onarımı
 * çivilemek.
 */
import fs from 'fs';
import path from 'path';
import { USD_BY_APPLE_PRODUCT_ID } from '../../src/features/store-product/catalog-prices.config';
import { TIER_GRANTS } from '../../src/features/subscription/grant/tier-grant.config';

function seedOku<T = any>(dosya: string): T[] {
  const ham = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'src/seed', dosya), 'utf-8'));
  if (Array.isArray(ham)) return ham;
  const dizi = Object.values(ham).find(v => Array.isArray(v));
  if (!dizi) throw new Error(`${dosya}: dizi bulunamadı`);
  return dizi as T[];
}

/** Gold basamakları: (appleProductId, usd, amount) — seed'ler birleştirilerek. */
function goldBasamaklari(): Array<{ pid: string; usd: number; amount: number; kur: number }> {
  const urunler = seedOku('storeproduct.seed.json');
  const harita = new Map<string, string>(
    urunler.map(u => [u.id, u.appleProductId ?? u.productId]),
  );
  return seedOku('topup.seed.json')
    .map(t => {
      const pid = harita.get(t.storeProductId);
      const usd = pid ? (USD_BY_APPLE_PRODUCT_ID as Record<string, number>)[pid] : undefined;
      return pid && usd ? { pid, usd, amount: Number(t.amount), kur: Number(t.amount) / usd } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null && /gold/i.test(x.pid))
    .sort((a, b) => a.usd - b.usd);
}

describe('Gold merdiveni — daha çok ödeyen daha kötüsünü alamaz', () => {
  it('🔴 VAKUM KORUMASI: merdiven gerçekten okundu (en az 3 basamak)', () => {
    // Bu test olmadan aşağıdaki monotoniklik kontrolü BOŞ dizide de yeşil
    // kalırdı — `all([])` daima doğrudur. Bu tuzağa bu nöbeti yazarken
    // fiilen düşüldü ve ölçüm onu yakaladı; kayda geçer.
    const b = goldBasamaklari();
    expect(b.length).toBeGreaterThanOrEqual(3);
    b.forEach(x => {
      expect(x.amount).toBeGreaterThan(0);
      expect(x.usd).toBeGreaterThan(0);
    });
  });

  it('KUR MONOTONİK: her basamak bir öncekinden İYİ (Gold/$ artar)', () => {
    const b = goldBasamaklari();
    const bozuk = b
      .slice(1)
      .map((x, i) => ({ onceki: b[i], simdi: x }))
      .filter(({ onceki, simdi }) => simdi.kur <= onceki.kur)
      .map(
        ({ onceki, simdi }) =>
          `${simdi.pid} ($${simdi.usd} → ${Math.round(simdi.kur)} Gold/$) ` +
          `bir ÖNCEKİNDEN kötü/eşit: ${onceki.pid} ($${onceki.usd} → ${Math.round(onceki.kur)} Gold/$)`,
      );

    expect({
      merdiven: b.map(x => `${x.pid} $${x.usd} = ${x.amount} Gold (${Math.round(x.kur)}/$)`),
      bozuk,
    }).toMatchObject({ bozuk: [] });
  });

  it('HİÇBİR BASAMAK ÖLÜ DEĞİL: aynı parayla alt basamağı tekrarlamak daha iyi olamaz', () => {
    // Ölü SKU'nun asıl tanımı bu: $4,99'luk basamak, beş kez $0,99 almaktan
    // kötüyse o basamağı kimse almaz. Monotoniklikten AYRI bir testtir —
    // monotonik bir merdivende bile bir basamak "tekrar"a yenilebilir.
    const b = goldBasamaklari();
    const taban = b[0];
    const olu = b
      .slice(1)
      .filter(x => {
        const tekrarAdedi = Math.floor(x.usd / taban.usd);
        return tekrarAdedi >= 1 && taban.amount * tekrarAdedi >= x.amount;
      })
      .map(x => {
        const n = Math.floor(x.usd / taban.usd);
        return `${x.pid}: ${x.amount} Gold — ama ${n}× ${taban.pid} = ${taban.amount * n} Gold`;
      });
    expect({ oluBasamaklar: olu }).toMatchObject({ oluBasamaklar: [] });
  });
});

/* ═══════════════════════════════════════════════════════════════════════════
 * SINIFLAR ARASI KUR — ABONELİK, GOLD PAKETİNİ DOMİNE EDEMEZ (2026-08-22)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ═══ KUSUR NEYDİ, NASIL GÖRÜNÜYORDU ═════════════════════════════════════════
 * Yukarıdaki üç nöbet merdiveni KENDİ İÇİNDE ölçüyor: `goldBasamaklari()`
 * `/gold/i.test(x.pid)` ile SADECE `gold_*` SKU'larını süzüyor. Yani bu dosyada
 * `sub.` deseni bugüne dek SIFIR isabetti ve **sınıflar arası kur hiç
 * ölçülmüyordu**. Ölçüldüğünde çıkan tablo (bugünkü kod + seed'ler):
 *
 *   $0,99 tek seferlik  gold_tier_1  → 1.000 Gold            = 1.010,1 Gold/$
 *   $0,99/ay abonelik   sub.basic    → 1.500 Gold + 2B/1C    = 1.515,2 Gold/$
 *
 * Aynı parayı tek seferlik ödeyen oyuncu, abone olandan İLK AYDA BİLE daha AZ
 * Gold alıyor — üstelik abonelik yanında scroll da veriyor. Bu STRICT
 * DOMİNASYON: Gold paketi hiçbir boyutta kazanmıyor. Ve dört yerde birden:
 * `gold_tier2` hem `sub.basic`e hem `sub.premium`a, `gold_tier3` ise
 * `sub.pro`ya (2.502,5 < 2.502,8 — kıl payı ama YÖN aynı) yeniliyor.
 *
 * ═══ ⚠ YETKİ SINIRI — BU DOSYA HİÇBİR SAYI ÖNERMEZ (§4.10.A · K1/K6) ════════
 * Basamak DEĞERLERİ ekonomi kararıdır ve Reader'ındır. Bu blok bir fiyat/miktar
 * teklif etmez; yalnız BUGÜN ÖLÇÜLEN dominasyonu KAYDA GEÇİRİR ve büyümesini
 * engeller. Kararın kendisi (Gold paketini mi yükseltmek, aylık grant'ı mı
 * indirmek — özellikle `TIER_GRANTS[1].monthly.gold` ↔ `topup-001.amount`
 * çifti) EKONOMİ KARARI OLARAK AÇIK; bu nöbet onu KAPATMAZ, GÖRÜNÜR TUTAR.
 *
 * ═══ NEDEN "KIRMIZI DOĞAN TEST" DEĞİL, CIRCIR ═══════════════════════════════
 * Bu iddia bugün ihlal hâlinde. Düz bir `expect(ters).toEqual([])` yazmak süiti
 * kırmızıya düşürürdü ve `scripts/test-gate.sh` onu "TABANDA OLMAYAN KIRMIZI
 * SÜİT" sayıp DEPLOY'U BLOKLARDI — yani bir ölçüm bulgusu, ekonomi kararı
 * verilene kadar gelir hattını kapatırdı. Emsal ve doğru desen aynı depoda
 * yazılı (`tools/test-baseline.json`): **belgeli borç + cırcır**.
 *
 * CIRCIR BURADA İKİ YÖNLÜ, BİLEREK:
 *   · ölçülen küme BÜYÜRSE  → REGRESYON  → KIRMIZI
 *   · ölçülen küme KÜÇÜLÜRSE → borç kapandı → yine KIRMIZI ("tabanı DÜŞÜR")
 * İkincisi `test-gate.sh`in kendi uyarısının sertleştirilmiş hâlidir
 * ("borç kapandıysa taban AYNI COMMIT'te düşürülmeli, yoksa cırcır gevşer").
 * Yan faydası: kapı TEK YÖNLÜ değil — tek yönlü bir kapıyı `all([])` de geçer.
 *
 * ═══ İKİZ SÖZLÜK YAZILMADI ══════════════════════════════════════════════════
 * Abonelik SKU'su ↔ `TIER_GRANTS` kademesi eşlemesi için tablo YAZILMADI:
 * `tests/subscription/store-promise-parity.test.ts` içinde `KADEMELER` zaten
 * var (yerel) ve `src/seed/start.ts` içinde `tierLevel` satırları var (dışa
 * aktarılmamış). Üçüncü bir kopya kaçınılmaz olarak üçüncü bir gerçeğe ayrışır.
 * Bunun yerine eşleme İKİ BAĞIMSIZ YOLDAN türetilip KARŞILAŞTIRILIYOR:
 *   (1) SEED SIRASI — `storeproduct.seed.json`daki `.sub.` satırlarının sırası.
 *       Gerçek yetki bu: `src/seed/start.ts` `store-product-004→tierLevel 1`,
 *       `005→2`, `006→3`, `007→4` diye bağlıyor (dışa aktarılmadığı için
 *       import edilemiyor, ama SIRASI aynı dosyadan okunabiliyor).
 *   (2) FİYAT SIRASI — kademe numarası fiyatla birlikte artar (config'in kendi
 *       başlıkları: "Tier 1 — Basic ($0.99)" … "Tier 4 — Ultimate ($44.99)").
 * İkisi AYNI diziyi vermezse eşleme BELİRSİZDİR ve test RET eder. Tek bir
 * türetime güvenmek, sessiz kaymaya açık kapı bırakırdı: `sub.pro` $0,50'ye
 * çekilse fiyat sırası kademeleri yeniden dağıtır ve kimse duymazdı.
 * Ek çiviler: SKU sayısı = kademe sayısı, fiyatlar BİRBİRİNDEN FARKLI, aylık
 * Gold artan.
 *
 * ⚠ KAPSAM SINIRI (dürüstlük notu): Highway Pass (`pack.hpremium.s*`, $4,99)
 * tekrarlayan bir hat ama `TIER_GRANTS` kademesi YOK — Gold/$ kuru bu bloktan
 * türetilemez, kapsam dışıdır. "Ölçülmedi" ile "temiz" karıştırılmasın.
 */

interface AbonelikBasamagi {
  pid: string;
  usd: number;
  aylikGold: number;
  kur: number;
}

/** `TIER_GRANTS` nesnesinde GERÇEKTEN duran kademeler (varsayım değil, okuma). */
function tierSeviyeleri(): Array<1 | 2 | 3 | 4> {
  const koddaki = new Set(Object.keys(TIER_GRANTS).map(Number));
  return ([1, 2, 3, 4] as const).filter(s => koddaki.has(s));
}

/** Abonelik SKU'ları — SEED SIRASINDA (kademe sırasının gerçek yetkisi). */
function abonelikSkulari(): string[] {
  return seedOku('storeproduct.seed.json')
    .map(u => String(u.appleProductId ?? u.productId ?? ''))
    .filter(pid => /\.sub\./.test(pid));
}

/**
 * Abonelik basamakları: (appleProductId, usd, aylık Gold) — hiçbiri sabit
 * yazılmaz. USD katalogdan, Gold `TIER_GRANTS[n].monthly.gold`tan gelir.
 */
function abonelikBasamaklari(): AbonelikBasamagi[] {
  const seviyeler = tierSeviyeleri();
  return abonelikSkulari().map((pid, i) => {
    const usd = (USD_BY_APPLE_PRODUCT_ID as Record<string, number>)[pid];
    const seviye = seviyeler[i];
    const aylikGold = seviye === undefined ? NaN : TIER_GRANTS[seviye].monthly.gold;
    return { pid, usd, aylikGold, kur: aylikGold / usd };
  });
}

/**
 * KARŞILAŞTIRMA IZGARASI — her Gold basamağı × AYNI ya da DAHA UCUZ her
 * abonelik kademesi. `ters` alanı sonucu taşır; ızgaranın BOYU ise ölçümün
 * gerçekten koştuğunun kanıtıdır (aşağıdaki vakum testi onu sayar).
 */
function kurIzgarasi(): Array<{ anahtar: string; ters: boolean; satir: string }> {
  const izgara: Array<{ anahtar: string; ters: boolean; satir: string }> = [];
  for (const g of goldBasamaklari()) {
    for (const s of abonelikBasamaklari()) {
      if (s.usd > g.usd) continue;
      const ters = g.kur < s.kur;
      izgara.push({
        anahtar: `${g.pid} < ${s.pid}`,
        ters,
        satir:
          `${g.pid} ($${g.usd} → ${g.kur.toFixed(1)} Gold/$) ` +
          `${ters ? 'YENİLİYOR' : 'dayanıyor'}: ` +
          `${s.pid} ($${s.usd}/ay → ${s.kur.toFixed(1)} Gold/$ aylık)`,
      });
    }
  }
  return izgara;
}

/**
 * BELGELİ BORÇ — 2026-08-22'de ÖLÇÜLEN dominasyon çiftleri.
 *
 * Bu liste bir HEDEF değil, bir TUTANAK. Kaynak sayılar teste GÖMÜLMEZ
 * (seed + config'ten okunur); gömülü olan yalnız "bugün hangi çiftler ters"
 * hükmüdür. Ekonomi kararı indiğinde bu liste AYNI COMMIT'te güncellenir —
 * test zaten bunu dayatır (küçülme de kırmızıdır).
 */
const BILINEN_DOMINASYON = [
  'com.cryptohighway.gold_tier_1 < com.cryptohighway.sub.basic',
  'com.cryptohighway.gold_tier2 < com.cryptohighway.sub.basic',
  'com.cryptohighway.gold_tier2 < com.cryptohighway.sub.premium',
  'com.cryptohighway.gold_tier3 < com.cryptohighway.sub.pro',
].sort();

describe('Sınıflar arası kur — abonelik, Gold paketini domine edemez', () => {
  it('🔴 VAKUM: abonelik merdiveni gerçekten okundu (en az 4 kademe)', () => {
    const a = abonelikBasamaklari();
    expect(a.length).toBeGreaterThanOrEqual(4);

    // Sıralamayla türetilen eşleme ANCAK bu koşullar altında geçerlidir.
    // Biri bozulursa kademe↔SKU eşleşmesi sessizce kayar; o yüzden RET.
    expect(a.length).toBe(Object.keys(TIER_GRANTS).length);
    expect(new Set(a.map(x => x.usd)).size).toBe(a.length); // eşit fiyat = belirsiz sıra
    a.forEach((x, i) => {
      expect(x.usd).toBeGreaterThan(0);
      expect(x.aylikGold).toBeGreaterThan(0);
      expect(Number.isFinite(x.kur)).toBe(true);
      if (i > 0) expect(x.aylikGold).toBeGreaterThan(a[i - 1].aylikGold);
    });
  });

  it('🔴 EŞLEME İKİ BAĞIMSIZ YOLDAN AYNI ÇIKIYOR (seed sırası = fiyat sırası)', () => {
    // Kademe↔SKU bağı bu dosyanın en zayıf halkası: `start.ts` içindeki
    // `tierLevel` tablosu dışa aktarılmamış, import edilemiyor. Tek bir
    // türetime güvenmek sessiz kaymaya açık kapı bırakırdı. İki bağımsız
    // okuma (seed sırası · fiyat sırası) AYNI diziyi vermezse eşleme
    // BELİRSİZDİR ve buradaki bütün hükümler geçersizdir.
    const a = abonelikBasamaklari();
    const fiyataGore = [...a].sort((x, y) => x.usd - y.usd).map(x => x.pid);
    expect(fiyataGore).toEqual(a.map(x => x.pid));
  });

  it('🔴 VAKUM: karşılaştırma IZGARASI boş değil (`all([])` tuzağı)', () => {
    // Bu nöbetin can damarı. Aşağıdaki cırcır "ters çift listesi" üzerinden
    // hüküm verir; okuma kırılıp ızgara boşalırsa o liste de boşalır ve kapı
    // SEVİNEREK geçerdi — başarısızlık, başarıyla aynı şekle sahip olurdu.
    // O yüzden burada YAPILAN KARŞILAŞTIRMA sayılır, BULUNAN KUSUR değil.
    const izgara = kurIzgarasi();
    expect(izgara.length).toBeGreaterThanOrEqual(6);
    expect(new Set(izgara.map(x => x.anahtar)).size).toBe(izgara.length);
  });

  it('CIRCIR: ölçülen dominasyon, kayda geçmiş tabanla BİREBİR aynı', () => {
    const izgara = kurIzgarasi();
    const olculen = izgara
      .filter(x => x.ters)
      .map(x => x.anahtar)
      .sort();

    // ÖLÇÜM RAPORU — kalemin istediği çıktı. Kırmızı olmasa da her koşuda basar,
    // böylece "ters çift listesi" gözle de doğrulanabilir.
    // eslint-disable-next-line no-console
    console.log(
      '\n── SINIFLAR ARASI KUR IZGARASI ──\n' +
        izgara.map(x => `  ${x.ters ? '✕' : '✓'} ${x.satir}`).join('\n') +
        `\n  → ters çift: ${olculen.length} / karşılaştırma: ${izgara.length}` +
        '\n  → EKONOMİ KARARI AÇIK: TIER_GRANTS[1].monthly.gold ↔ topup-001.amount\n',
    );

    const yeni = olculen.filter(k => !BILINEN_DOMINASYON.includes(k));
    const kapanan = BILINEN_DOMINASYON.filter(k => !olculen.includes(k));

    expect({
      yeniDominasyon: yeni, // BÜYÜDÜ → regresyon
      kapananDominasyon: kapanan, // KÜÇÜLDÜ → iyi haber, ama tabanı bu commit'te düşür
    }).toMatchObject({ yeniDominasyon: [], kapananDominasyon: [] });
  });
});
