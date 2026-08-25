/**
 * GOLD KURU CIRCIRI — GEREK-1166 (2026-08-25)
 *
 * ═══ KURAL ═══════════════════════════════════════════════════════════════
 * Anayasa: *"Hiçbir grant kendi Gold kataloğunun kurunu yiyemez."*
 *
 * Mekanizma: Gold doğrudan satılıyor (`gold_tier_1/2/3`). Bir abonelik aynı
 * doları karşılığında Gold kataloğundan **daha iyi kur** veriyorsa, katalog
 * ölür — kimse Gold satın almaz, herkes aboneliği bozdurur. Bu, §4h'de
 * kapatılan nakit→Gold aklama rayının **kardeşi**: orada ray pazardan
 * geçiyordu, burada kataloğun kendi içinden.
 *
 * ═══ ÖLÇÜM — VE PLAN METNİ ÇÜRÜDÜ ════════════════════════════════════════
 * Plan yıllardır *"Ultimate $44.99 → 10.000.000 Gold = 222.272 Gold/$"* diye
 * taşıyordu ve K1 kararının tüm gerekçesi o sayıydı. **Koda vurulunca çürüdü:**
 * `tier-grant.config.ts` Ultimate first-grant'ı **225.000** Gold. Yani gerçek
 * oran 222.272 değil **5.001 Gold/$** — iddia edilenin **1/44'ü**.
 *
 * Bugünkü tam tablo (bu test onu hesaplıyor, elle yazmıyor):
 *
 *     KATALOG                     GRANT
 *     gold_tier_1  1.010 Gold/$   Basic     1.515 Gold/$
 *     gold_tier2   1.503 Gold/$   Premium   2.010 Gold/$
 *     gold_tier3   2.503 Gold/$   Pro       2.503 Gold/$  ← katalogla TAM EŞİT
 *                                 Ultimate  5.001 Gold/$  ← katalogun 2 katı
 *
 * ⇒ Kural bugün **Ultimate'ta ihlal**, Pro'da tam sınırda (eşitlik — kasıtlı
 *   bir tavan gibi duruyor). Ve Ultimate'ın içeriği **DONMUŞ bir Reader
 *   kararıdır** (K1: *"yeniden AÇILMAZ"*).
 *
 * ═══ NEDEN KAPI DEĞİL CIRCIR ═════════════════════════════════════════════
 * Kuralı bugün olduğu gibi dayatan bir test, DONMUŞ bir kararı ihlal olarak
 * işaretler ve ilk koşuda kırmızı yanar — yani doğduğu gün "sus" edilir.
 * Kuralı hiç yazmamak ise sınırı serbest bırakır: yarın Ultimate 500.000'e
 * çıkarsa hiçbir şey konuşmaz.
 *
 * ⇒ Cırcır: **bugünkü en kötü oran TABANDIR ve ARTAMAZ.** Mevcut sapma
 *   belgelenmiş bir istisna olarak yaşar; yeni sapma doğamaz. Aynı desen
 *   `kritik_kapisiz_circiri` · C8/C9 dil borcu · dokunuş cırcırında kullanıldı.
 *
 * ⚠ TABAN DÜŞERSE AYNI COMMIT'TE GÜNCELLENİR (cırcır kuralı). Test bunu
 *   açıkça söyler: sayı iyileşmişse taban da iner, yoksa cırcır dişini kaybeder.
 */
import { TIER_GRANTS } from '../../src/features/subscription/grant/tier-grant.config';
import { USD_BY_APPLE_PRODUCT_ID } from '../../src/features/store-product/catalog-prices.config';
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '..', '..');

/**
 * ⚠ EŞLEMELER ELLE YAZILMAZ, SEED'DEN TÜRETİLİR.
 * İlk yazımda `storeProductAppleId` ve `TIER_GRANTS.BASIC` gibi alan adlarını
 * TAHMİN ETMİŞTİM; ikisi de yanlıştı ve her iki liste BOŞ döndü. Vakum testi
 * yakaladı — ama asıl ders şu: eşlemeyi elle yazmak, seed değiştiğinde sessizce
 * ayrışır. Zincir artık uçtan uca seed dosyalarından okunuyor:
 *
 *     topup.seed.json     amount + storeProductId
 *          ↓ storeproduct.seed.json  id → appleProductId
 *     catalog-prices.config.ts  appleProductId → USD
 *
 *     subscription-plans.ts  tierLevel → storeProductSeedId → appleProductId
 *          ↓ tier-grant.config.ts  TIER_GRANTS[tierLevel].firstGrant.gold
 */
function seedOku<T>(rel: string): T[] {
  const ham = JSON.parse(fs.readFileSync(path.join(KOK, rel), 'utf-8'));
  return Array.isArray(ham) ? (ham as T[]) : [];
}

/** `store-product-00N` → `com.cryptohighway.*` */
function skuHaritasi(): Map<string, string> {
  const m = new Map<string, string>();
  for (const x of seedOku<Record<string, unknown>>('src/seed/storeproduct.seed.json')) {
    if (typeof x.id === 'string' && typeof x.appleProductId === 'string') {
      m.set(x.id, x.appleProductId);
    }
  }
  return m;
}

/** Gold kataloğu: `topup.seed.json` miktarı × katalog USD fiyatı. */
function katalogKurlari(): { sku: string; gold: number; usd: number; kur: number }[] {
  const sku = skuHaritasi();
  const out: { sku: string; gold: number; usd: number; kur: number }[] = [];
  for (const satir of seedOku<Record<string, unknown>>('src/seed/topup.seed.json')) {
    // ⚠ Şekil DENETLENİR, cast edilmez ([[feedback_cast_iddiadir]]).
    if (satir.currency !== 'GOLD') continue;
    const gold = typeof satir.amount === 'number' ? satir.amount : null;
    const apple = typeof satir.storeProductId === 'string' ? sku.get(satir.storeProductId) : undefined;
    if (gold === null || !apple) continue;
    const usd = USD_BY_APPLE_PRODUCT_ID[apple];
    if (typeof usd !== 'number' || usd <= 0) continue;
    out.push({ sku: apple, gold, usd, kur: gold / usd });
  }
  return out;
}

/** Abonelik grant kurları: first-grant Gold × plan USD fiyatı. */
function grantKurlari(): { plan: string; gold: number; usd: number; kur: number }[] {
  const sku = skuHaritasi();
  const plansKaynak = fs.readFileSync(path.join(KOK, 'src/seed/subscription-plans.ts'), 'utf-8');
  const out: { plan: string; gold: number; usd: number; kur: number }[] = [];

  // `name: 'X Monthly'` … `storeProductSeedId: 'store-product-00N'` … `tierLevel: N`
  const bloklar = plansKaynak.split(/\n\s*\{/);
  for (const blok of bloklar) {
    const ad = blok.match(/name:\s*'([^']+)'/);
    const seedId = blok.match(/storeProductSeedId:\s*'([^']+)'/);
    const tier = blok.match(/tierLevel:\s*(\d+)/);
    if (!ad || !seedId || !tier) continue;
    const tierLevel = Number(tier[1]);
    // ⚠ VIP Lifetime `tierLevel: 99` — TIER_GRANTS'te karşılığı YOK ve
    // olmaması DOĞRU (ömür-boyu hediye, satılan bir kur değil). Sessizce
    // atlanır ama sayım testinde görünür.
    const bundle = (TIER_GRANTS as Record<number, any>)[tierLevel];
    const gold = bundle?.firstGrant?.gold;
    const apple = sku.get(seedId[1]);
    if (typeof gold !== 'number' || gold <= 0 || !apple) continue;
    const usd = USD_BY_APPLE_PRODUCT_ID[apple];
    if (typeof usd !== 'number' || usd <= 0) continue;
    out.push({ plan: ad[1], gold, usd, kur: gold / usd });
  }
  return out;
}

/**
 * TABAN — bugünkü en kötü (en yüksek) grant/katalog oranı.
 *
 * 5.001 Gold/$ (Ultimate) ÷ 2.503 Gold/$ (gold_tier3) ≈ 1.998
 * Yuvarlama payı: 2.0. Bu sayı DÜŞEBİLİR, ARTAMAZ.
 *
 * ⚠ 2.0'ın anlamı: *"en cömert abonelik, en iyi Gold paketinin iki katı kur
 * veriyor."* Bu bir hedef DEĞİL, bugünkü gerçeğin kaydı. Hedef 1.0'dır
 * (grant katalogla eşit ya da daha kötü) ve oraya inen her adım tabanı düşürür.
 */
const TABAN_ORAN = 2.0;

describe('GOLD KURU CIRCIRI — GEREK-1166', () => {
  it('🔴 VAKUM: her iki taraf da ÖLÇÜLEBİLDİ (boş liste hüküm veremez)', () => {
    // "0 ihlal buldum" ile "hiçbir şey okuyamadım" aynı şekle sahiptir
    // ([[feedback_vakum_basari]]). Sayılar açıkça basılır.
    const katalog = katalogKurlari();
    const grant = grantKurlari();
    expect(katalog.length).toBeGreaterThanOrEqual(3);
    expect(grant.length).toBeGreaterThanOrEqual(4);
  });

  it('🔴 DAĞILIM BASILIR — tek sayı karara çevrilmeden önce', () => {
    // Bu turda kayıtlı ders: sayıyı karara çevirmeden ÖNCE dağılımını bas.
    const katalog = katalogKurlari().sort((a, b) => b.kur - a.kur);
    const grant = grantKurlari().sort((a, b) => b.kur - a.kur);
    const satirlar = [
      'KATALOG (Gold/$):',
      ...katalog.map(k => `  ${k.sku.padEnd(34)} ${k.gold} / $${k.usd} = ${k.kur.toFixed(0)}`),
      'GRANT (Gold/$):',
      ...grant.map(g => `  ${g.plan.padEnd(34)} ${g.gold} / $${g.usd} = ${g.kur.toFixed(0)}`),
    ];
    // Çıktı testin kendi kaydı; kırılınca okunacak olan budur.
    console.log(satirlar.join('\n'));
    expect(satirlar.length).toBeGreaterThan(6);
  });

  it('🔴 CIRCIR: hiçbir grant, en iyi katalog kurunun TABAN katından fazlasını vermez', () => {
    const enIyiKatalog = Math.max(...katalogKurlari().map(k => k.kur));
    expect(enIyiKatalog).toBeGreaterThan(0);

    const asanlar = grantKurlari()
      .map(g => ({ ...g, oran: g.kur / enIyiKatalog }))
      .filter(g => g.oran > TABAN_ORAN)
      .map(g => `${g.plan}: ${g.kur.toFixed(0)} Gold/$ = katalogun ${g.oran.toFixed(2)}× katı`);

    // Bir grant tabanı aşarsa Gold kataloğu o tier için ÖLÜR: kimse Gold
    // satın almaz, aboneliği bozdurur.
    expect(asanlar).toEqual([]);
  });

  it('🔴 TABAN BAYAT DEĞİL — gerçek oran düştüyse taban da düşmeli', () => {
    const enIyiKatalog = Math.max(...katalogKurlari().map(k => k.kur));
    const enKotuGrant = Math.max(...grantKurlari().map(g => g.kur));
    const gercek = enKotuGrant / enIyiKatalog;
    // Cırcırın dişi: gerçek oran tabanın belirgin altına indiyse taban AYNI
    // COMMIT'te güncellenmeli. Aksi hâlde cırcır gevşek kalır ve bir
    // kötüleşmeyi sessizce kabul eder.
    expect(gercek).toBeGreaterThan(TABAN_ORAN - 0.5);
  });
});
