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
