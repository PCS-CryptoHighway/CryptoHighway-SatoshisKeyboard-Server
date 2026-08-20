/**
 * ABONELİK GELİRİ NÖBETİ (2026-08-20).
 *
 * ═══ KAPATTIĞI KUSUR ═════════════════════════════════════════════════════
 * YAPISALDI: `PurchaseType` enum'ında SUBSCRIPTION yok → abonelik `Purchase`
 * tablosunda hiç doğamaz → gelir okumalarının HİÇBİRİ tekrarlayan hattı
 * görmüyordu. Kataloğun tek tekrarlayan gelir hattı ölçüm dışıydı.
 *
 * ═══ 🔴 BU DOSYA BİR KEZ KÖR YAZILDI — kayda geçer ══════════════════════
 * İlk yazımı DB'ye kurulum yapıyordu ve `Tests: 5 passed` bastı. **İki
 * mutasyon da geçti**: test veritabanında abonelik seed'i yok (0 plan /
 * 0 storeProduct), bu yüzden iki davranış testi ATLANIYORDU. Nöbet uyarıyı
 * BASMIŞTI (`ATLANDI — "0 sorun" DEĞİLDİR`) ama ben yalnız "5 passed"
 * okudum. Üstelik testlerden biri SESSİZCE atlıyordu — sessiz atlama
 * yasağını başlığında yazan bir dosyada.
 *
 * Düzeltme mekanizmaya yazıldı: karar `hesaplaAbonelikGeliri()` SAF
 * fonksiyonuna çıkarıldı. Kapı artık DB durumuna bağlı değil — her ortamda
 * koşar ve mutasyonla kanıtlanabilir. [[feedback-vakum-basari]]
 *
 * ═══ ÇİVİLENEN İKİ TUZAK (ikisi de bu deponun YAŞANMIŞ hatası) ══════════
 * (1) HEDİYE ≠ GELİR — kurucu ödülü ömür boyu Basic veriyor
 *     (`originalTransactionId` NULL). Saymak, geliri KENDİ hediyemizle
 *     şişirmek olurdu.
 * (2) BİLİNMEYEN ≠ SIFIR — `SUM(NULL)` bir kez dokuz satışı sessizce yuttu
 *     ve `/admin/kpi` "9 satış, 0 dolar" bastı.
 */
import {
  hesaplaAbonelikGeliri,
  type AbonelikSatiri,
} from '../../src/features/analytics/subscription-revenue.service';
import { USD_BY_APPLE_PRODUCT_ID } from '../../src/features/store-product/catalog-prices.config';

const ULTIMATE = 'com.cryptohighway.sub.ultimate';
const BASIC = 'com.cryptohighway.sub.basic';
const PRO = 'com.cryptohighway.sub.pro';

const odemeli = (appleProductId: string | null, i = 0): AbonelikSatiri => ({
  originalTransactionId: `tx-${i}`,
  storeProduct: appleProductId ? { appleProductId } : null,
});
const hediye = (appleProductId: string): AbonelikSatiri => ({
  originalTransactionId: null,
  storeProduct: { appleProductId },
});

describe('Abonelik geliri — tekrarlayan hat görünür', () => {
  it('🔴 VAKUM KORUMASI: fiyat kaynağı gerçekten dolu (katalog dört kademe taşır)', () => {
    // Katalog boşalsa aşağıdaki her test "0 = 0" diye yeşil kalırdı.
    const subFiyatlari = Object.keys(USD_BY_APPLE_PRODUCT_ID).filter(k => k.includes('.sub.'));
    expect(subFiyatlari.length).toBeGreaterThanOrEqual(4);
    expect(USD_BY_APPLE_PRODUCT_ID[ULTIMATE]).toBeGreaterThan(0);
    expect(USD_BY_APPLE_PRODUCT_ID[BASIC]).toBeGreaterThan(0);
  });

  it("ÖDEMELİ abonelik MRR'ye girer — fiyat KATALOGDAN, uydurmadan", () => {
    const r = hesaplaAbonelikGeliri([odemeli(ULTIMATE, 1), odemeli(BASIC, 2), odemeli(PRO, 3)]);
    const beklenen = Number(
      (
        USD_BY_APPLE_PRODUCT_ID[ULTIMATE] +
        USD_BY_APPLE_PRODUCT_ID[BASIC] +
        USD_BY_APPLE_PRODUCT_ID[PRO]
      ).toFixed(2),
    );
    expect(r.paidActive).toBe(3);
    expect(r.mrrUsd).toBe(beklenen);
    expect(r.mrrFromSubscriptions).toBe(3);
    expect(r.mrrUnknownSubscriptions).toBe(0);
    expect(r.mrrNote).toBeUndefined();
  });

  it("🔴 TUZAK 1 — HEDİYE abonelik GELİR DEĞİLDİR: MRR'yi kıpırdatmaz", () => {
    const yalnizOdemeli = hesaplaAbonelikGeliri([odemeli(ULTIMATE, 1)]);
    const hediyeliDe = hesaplaAbonelikGeliri([
      odemeli(ULTIMATE, 1),
      hediye(BASIC),
      hediye(BASIC),
      hediye(PRO),
    ]);
    // Üç hediye eklendi: MRR AYNI KALIR.
    expect(hediyeliDe.mrrUsd).toBe(yalnizOdemeli.mrrUsd);
    expect(hediyeliDe.mrrUsd).toBe(USD_BY_APPLE_PRODUCT_ID[ULTIMATE]);
    // Ama görünmez de olmazlar — ayrı sayılır.
    expect(hediyeliDe.giftedActive).toBe(3);
    expect(hediyeliDe.paidActive).toBe(1);
  });

  it('🔴 TUZAK 2 — BİLİNMEYEN, SIFIR GİBİ SAYILMAZ: ayrı sayılır ve NOT bırakır', () => {
    const r = hesaplaAbonelikGeliri([
      odemeli(ULTIMATE, 1),
      odemeli(null, 2), // storeProduct bağlantısı yok
      odemeli('com.cryptohighway.sub.OLMAYAN', 3), // katalogda yok
    ]);
    expect(r.paidActive).toBe(3);
    // Bilinmeyenler toplama GİRMEZ.
    expect(r.mrrUsd).toBe(USD_BY_APPLE_PRODUCT_ID[ULTIMATE]);
    expect(r.mrrFromSubscriptions).toBe(1);
    expect(r.mrrUnknownSubscriptions).toBe(2);
    // Ve sessiz kalmaz.
    expect(r.mrrNote).toBeTruthy();
    expect(r.mrrNote).toContain('2/3');
  });

  it('MRR tek başına okunamaz — payda DAİMA mutabık', () => {
    const r = hesaplaAbonelikGeliri([odemeli(ULTIMATE, 1), odemeli(null, 2), hediye(BASIC)]);
    // `revenueUsd: 0` vakasının dersi: toplamın yanında payda olmalı.
    expect(r.mrrFromSubscriptions + r.mrrUnknownSubscriptions).toBe(r.paidActive);
    expect(r.paidActive + r.giftedActive).toBe(3);
  });

  it('byTier kırılımı MRR ile MUTABIK — merdivenin neresi sattığı okunur', () => {
    const r = hesaplaAbonelikGeliri([odemeli(BASIC, 1), odemeli(BASIC, 2), odemeli(ULTIMATE, 3)]);
    const toplam = r.byTier.reduce((t, x) => t + (x.usdEach ?? 0) * x.count, 0);
    expect(Number(toplam.toFixed(2))).toBe(r.mrrUsd);
    expect(r.byTier.reduce((t, x) => t + x.count, 0)).toBe(r.mrrFromSubscriptions);
    // En çok para getiren kademe BAŞTA — Ultimate 1×44.99 > Basic 2×0.99.
    expect(r.byTier[0].appleProductId).toBe(ULTIMATE);
  });

  it('BOŞ GİRDİ sıfır döner ama NOT bırakmaz — gürültü üretmez', () => {
    const r = hesaplaAbonelikGeliri([]);
    expect(r).toMatchObject({
      paidActive: 0,
      giftedActive: 0,
      mrrUsd: 0,
      mrrFromSubscriptions: 0,
      mrrUnknownSubscriptions: 0,
      byTier: [],
    });
    expect(r.mrrNote).toBeUndefined();
  });
});
