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
import { readFileSync } from 'fs';
import { resolve } from 'path';

const ULTIMATE = 'com.cryptohighway.sub.ultimate';
const BASIC = 'com.cryptohighway.sub.basic';
const PRO = 'com.cryptohighway.sub.pro';

const SIMDI = new Date('2026-08-21T00:00:00Z');
const GELECEK = new Date('2026-12-01T00:00:00Z');
const GECMIS = new Date('2026-06-04T00:00:00Z');

/** `isTest` kolonu bu andan SONRA doğan satırların mazereti YOKTUR. */
const KOLONDAN_SONRA = new Date('2026-09-07T00:00:00Z');
const KOLONDAN_ONCE = new Date('2026-08-01T00:00:00Z');

/**
 * ⚠ `isTest: false` VARSAYILAN ve bu bilinçli (0.18, 2026-09-06): bu dosyanın
 * eski testleri "gerçek para ödeyen abone" demek istiyordu; canlılık kolonu
 * gelince o niyet artık AÇIKÇA yazılıyor. Sandbox/bilinmeyen hâller ayrı
 * yardımcılarla kurulur ki hiçbir test "canlı" ile "canlılığı bilinmeyen"i
 * kazara aynı şey sanmasın.
 */
const odemeli = (
  appleProductId: string | null,
  i = 0,
  expiresAt: Date | null = GELECEK,
  sonOdeme: { priceMilliunits: number; priceCurrency: string } | null = null,
): AbonelikSatiri => ({
  originalTransactionId: `tx-${i}`,
  expiresAt,
  storeProduct: appleProductId ? { appleProductId } : null,
  sonOdeme,
  isTest: false,
  createdAt: KOLONDAN_SONRA,
});
/** SANDBOX ödemeli — para GİBİ görünür, hiç var olmamıştır. */
const sandbox = (appleProductId: string, i = 0): AbonelikSatiri => ({
  ...odemeli(appleProductId, i),
  isTest: true,
});
/** Canlılığı BİLİNMEYEN ödemeli — kolondan önce doğmuş (mazereti VAR). */
const bilinmeyenCanlilik = (appleProductId: string, i = 0): AbonelikSatiri => ({
  ...odemeli(appleProductId, i),
  isTest: null,
  createdAt: KOLONDAN_ONCE,
});
/** Canlılığı bilinmeyen ama kolondan SONRA doğmuş — yazma yolu susmuş. */
const canliliksizYeni = (appleProductId: string, i = 0): AbonelikSatiri => ({
  ...odemeli(appleProductId, i),
  isTest: null,
  createdAt: KOLONDAN_SONRA,
});
const hediye = (appleProductId: string, expiresAt: Date | null = null): AbonelikSatiri => ({
  originalTransactionId: null,
  expiresAt,
  storeProduct: { appleProductId },
  sonOdeme: null,
  isTest: false,
  createdAt: KOLONDAN_SONRA,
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
    const r = hesaplaAbonelikGeliri([odemeli(ULTIMATE, 1), odemeli(BASIC, 2), odemeli(PRO, 3)], SIMDI);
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
    const yalnizOdemeli = hesaplaAbonelikGeliri([odemeli(ULTIMATE, 1)], SIMDI);
    const hediyeliDe = hesaplaAbonelikGeliri([
      odemeli(ULTIMATE, 1),
      hediye(BASIC),
      hediye(BASIC),
      hediye(PRO),
    ], SIMDI);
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
    ], SIMDI);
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
    const r = hesaplaAbonelikGeliri([odemeli(ULTIMATE, 1), odemeli(null, 2), hediye(BASIC)], SIMDI);
    // `revenueUsd: 0` vakasının dersi: toplamın yanında payda olmalı.
    expect(r.mrrFromSubscriptions + r.mrrUnknownSubscriptions).toBe(r.paidActive);
    expect(r.paidActive + r.giftedActive).toBe(3);
  });

  it('byTier kırılımı MRR ile MUTABIK — merdivenin neresi sattığı okunur', () => {
    const r = hesaplaAbonelikGeliri([odemeli(BASIC, 1), odemeli(BASIC, 2), odemeli(ULTIMATE, 3)], SIMDI);
    const toplam = r.byTier.reduce((t, x) => t + (x.usdEach ?? 0) * x.count, 0);
    expect(Number(toplam.toFixed(2))).toBe(r.mrrUsd);
    expect(r.byTier.reduce((t, x) => t + x.count, 0)).toBe(r.mrrFromSubscriptions);
    // En çok para getiren kademe BAŞTA — Ultimate 1×44.99 > Basic 2×0.99.
    expect(r.byTier[0].appleProductId).toBe(ULTIMATE);
  });

  it('BOŞ GİRDİ sıfır döner ama NOT bırakmaz — gürültü üretmez', () => {
    const r = hesaplaAbonelikGeliri([], SIMDI);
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

describe('🔴 ZOMBİ ABONELİK — status ACTIVE ama expiresAt GEÇMİŞ', () => {
  /**
   * Prod'da ÖLÇÜLDÜ (2026-08-21): 2026-05-05 başlangıçlı bir abonelik
   * `status: ACTIVE` taşıyor ama `expiresAt` 2026-06-04'te dolmuş — 2,5 ay
   * önce. `subscription-monthly-grant.job` bunu ZATEN atlıyor ve gerekçesi
   * kendi yorumunda yazılı: *"expiresAt expired ise skip (aslında
   * status=EXPIRED olmalı ama güvenlik)"*.
   *
   * Bu servis o kuralı UYGULAMIYORDU: ödemeli bir zombi MRR'ye girer ve
   * geliri ÖLÜ bir abonelikle şişirirdi — tam da bu dosyanın engellemek için
   * yazıldığı sınıf. Aynı olguya bakan iki kapı farklı cevap veriyordu.
   */
  it('ZOMBİ MRR\'ye GİRMEZ — ölü abonelik geliri şişiremez', () => {
    const canliMrr = hesaplaAbonelikGeliri([odemeli(ULTIMATE, 1)], SIMDI).mrrUsd;
    const zombiliDe = hesaplaAbonelikGeliri(
      [odemeli(ULTIMATE, 1), odemeli(ULTIMATE, 2, GECMIS)],
      SIMDI,
    );
    expect(zombiliDe.mrrUsd).toBe(canliMrr);
    expect(zombiliDe.paidActive).toBe(1);
  });

  it('ZOMBİ GİZLENMEZ — ayrı sayılır (durum makinesi kusuru görünür kalsın)', () => {
    const r = hesaplaAbonelikGeliri(
      [odemeli(ULTIMATE, 1), odemeli(BASIC, 2, GECMIS), hediye(BASIC, GECMIS)],
      SIMDI,
    );
    expect(r.zombieActive).toBe(2);
    expect(r.paidActive).toBe(1);
    expect(r.giftedActive).toBe(0);
  });

  it('🔴 expiresAt NULL zombi DEĞİLDİR — ömür-boyu hediye böyle taşınır', () => {
    // Bu ayrım kritik: NULL'u zombi saymak 13 kurucu hediyesini yok ederdi.
    const r = hesaplaAbonelikGeliri([hediye(BASIC, null), hediye(BASIC, null)], SIMDI);
    expect(r.zombieActive).toBe(0);
    expect(r.giftedActive).toBe(2);
  });
});

/**
 * ═══ ÖLÇÜM ↔ TAHMİN AYRIMI (2026-08-21) ═════════════════════════════════
 *
 * Apple ödemeyi oyuncunun PARA BİRİMİNDE bildirir (₺, €…). `mrrUsd` ise USD.
 * Bu depoda DÖVİZ KURU YOK (ölçüldü: `exchangeRate|fxRate|toUsd` → 0 isabet).
 * Dolayısıyla ölçülen tutar USD toplamına **ÇEVRİLEMEZ** — uydurma kur
 * kullanmak, bu servisin engellemek için var olduğu hatanın ta kendisi olurdu.
 *
 * Sözleşme: `mrrUsd` bir TAHMİNDİR ve bunu SÖYLER (`mrrKaynak`); ölçülen
 * tutarlar para birimine göre AYRI raporlanır, hiçbiri toplanmaz; kaç
 * aboneliğin ölçüldüğü / tahmin edildiği ayrı sayılır.
 */
describe('🔴 ÖLÇÜM ↔ TAHMİN — kur yokken çevirmek YASAK', () => {
  it('mrrUsd KAYNAĞINI SÖYLER — sayı tek başına "gerçek gelir" diye okunamaz', () => {
    const r = hesaplaAbonelikGeliri([odemeli(ULTIMATE, 1)], SIMDI);
    expect(r.mrrKaynak).toBe('KATALOG_TAHMINI');
  });

  it('🔴 ÖLÇÜLEN TUTAR mrrUsd\'ye KARIŞMAZ — ₺ ödeme USD toplamını kıpırdatmaz', () => {
    const tahmin = hesaplaAbonelikGeliri([odemeli(ULTIMATE, 1)], SIMDI).mrrUsd;
    const olculu = hesaplaAbonelikGeliri(
      [odemeli(ULTIMATE, 1, GELECEK, { priceMilliunits: 1_499_000, priceCurrency: 'TRY' })],
      SIMDI,
    );
    // 1.499.000 milliunit ₺ = ₺1.499 — USD toplamına GİRMEZ.
    expect(olculu.mrrUsd).toBe(tahmin);
  });

  it('ÖLÇÜLEN TUTARLAR PARA BİRİMİNE GÖRE AYRI raporlanır (toplanmaz)', () => {
    const r = hesaplaAbonelikGeliri(
      [
        odemeli(ULTIMATE, 1, GELECEK, { priceMilliunits: 1_499_000, priceCurrency: 'TRY' }),
        odemeli(ULTIMATE, 2, GELECEK, { priceMilliunits: 1_299_000, priceCurrency: 'TRY' }),
        odemeli(BASIC, 3, GELECEK, { priceMilliunits: 990, priceCurrency: 'USD' }),
      ],
      SIMDI,
    );
    const byCur = Object.fromEntries(r.olculenByCurrency.map(x => [x.currency, x]));
    expect(byCur.TRY.count).toBe(2);
    expect(byCur.TRY.toplamMilliunits).toBe(2_798_000);
    expect(byCur.USD.count).toBe(1);
    expect(byCur.USD.toplamMilliunits).toBe(990);
    // 🔴 Hiçbir yerde TRY+USD toplanmış tek bir sayı YOK.
    expect(r.olculenByCurrency.length).toBe(2);
  });

  it('ÖLÇÜLEN / TAHMİNİ abonelik sayıları payda olarak MUTABIK', () => {
    const r = hesaplaAbonelikGeliri(
      [
        odemeli(ULTIMATE, 1, GELECEK, { priceMilliunits: 4499, priceCurrency: 'USD' }),
        odemeli(BASIC, 2), // ölçüm yok
        odemeli(PRO, 3), // ölçüm yok
      ],
      SIMDI,
    );
    expect(r.olculenAbonelik).toBe(1);
    expect(r.tahminiAbonelik).toBe(2);
    expect(r.olculenAbonelik + r.tahminiAbonelik).toBe(r.paidActive);
  });

  it('🔴 HEDİYE aboneliğin ölçümü de sayılmaz — ödeme değil', () => {
    const r = hesaplaAbonelikGeliri([hediye(BASIC), hediye(ULTIMATE)], SIMDI);
    expect(r.olculenAbonelik).toBe(0);
    expect(r.olculenByCurrency).toEqual([]);
  });
});

/**
 * ═══ GRACE PERIOD — ÖDEME BAŞARISIZ, GELİR DEĞİL (2026-08-21) ═══════════
 *
 * 🔴 BU KUSUR BENİM KENDİ KODUMDAYDI, bir günlük: `ODEYEN_DURUMLAR` dizisi
 * `['ACTIVE', 'GRACE_PERIOD']` idi. Apple'da GRACE_PERIOD'un anlamı **ödeme
 * BAŞARISIZ, hak geçici olarak sürüyor**. MRR "bize kim ÖDÜYOR" sorusudur;
 * başarısız ödemeyi saymak geliri ŞİŞİRİR — tam da bu servisin engellemek
 * için yazıldığı sınıf. (Prod'da 0 GRACE_PERIOD vardı: canlı etki YOK,
 * kusur GİZLİ. Gizli kusur, görünür kusurdan tehlikelidir.)
 *
 * ⚠ KANONİK YÜKLEMLE ÇELİŞMİYOR: `subscription.predicate.ts` "bu oyuncu HAK
 * ediyor mu" sorar (grace: EVET); burası "PARA AKIYOR mu" sorar (grace: HAYIR).
 * İki soru farklı olduğu için cevapları da farklıdır ve ayrım koda yazılıdır.
 */
describe('🔴 GRACE PERIOD — ödeme takıldı, MRR\'ye girmez', () => {
  it('grace sayısı RAPORLANIR — gizlenmez (churn\'ün en erken sinyali)', () => {
    const r = hesaplaAbonelikGeliri([odemeli(ULTIMATE, 1)], SIMDI, 3);
    expect(r.gracePeriodActive).toBe(3);
  });

  it('🔴 grace MRR\'yi KIPIRDATMAZ — 0 grace ile 5 grace aynı geliri verir', () => {
    const a = hesaplaAbonelikGeliri([odemeli(ULTIMATE, 1)], SIMDI, 0);
    const b = hesaplaAbonelikGeliri([odemeli(ULTIMATE, 1)], SIMDI, 5);
    expect(b.mrrUsd).toBe(a.mrrUsd);
    expect(b.paidActive).toBe(a.paidActive);
  });

  it('🔴 SORGU YALNIZ ACTIVE ÇEKER — `ODEYEN_DURUMLAR` grace İÇERMEZ', () => {
    // Yapısal çapa: dizinin kendisi. Davranış testi bunu göremez, çünkü
    // saf fonksiyon zaten süzülmüş satır alıyor — kusur SORGUDAYDI.
    const fs = require('fs') as typeof import('fs');
    const path = require('path') as typeof import('path');
    const ham = fs.readFileSync(
      path.join(process.cwd(), 'src/features/analytics/subscription-revenue.service.ts'),
      'utf-8',
    );
    const src = ham
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .map(l => {
        const i = l.indexOf('//');
        return i < 0 ? l : l.slice(0, i);
      })
      .join('\n');
    // Sökücü kör değil (gerekçe yorumda GRACE_PERIOD geçiyor):
    expect(ham).toMatch(/GRACE_PERIOD/);
    const dizi = /const ODEYEN_DURUMLAR\s*=\s*\[([^\]]*)\]/.exec(src);
    expect(dizi).not.toBeNull(); // vakum koruması
    expect(dizi![1]).toContain('ACTIVE');
    expect(dizi![1]).not.toContain('GRACE_PERIOD');
  });
});

describe('🔴 CANLILIK — sandbox abonelik GELİR DEĞİLDİR (0.18, 2026-09-06)', () => {
  it('SANDBOX abonelik MRR\'yi KIPIRDATMAZ — para gibi görünür, hiç var olmamıştır', () => {
    const yalnizCanli = hesaplaAbonelikGeliri([odemeli(ULTIMATE, 1)], SIMDI);
    const sandboxlyDa = hesaplaAbonelikGeliri(
      [odemeli(ULTIMATE, 1), sandbox(ULTIMATE, 2), sandbox(BASIC, 3)],
      SIMDI,
    );
    // İki sandbox eklendi: MRR AYNI KALIR.
    expect(sandboxlyDa.mrrUsd).toBe(yalnizCanli.mrrUsd);
    expect(sandboxlyDa.paidActive).toBe(1);
    // Ama GÖRÜNMEZ de olmazlar.
    expect(sandboxlyDa.sandboxActive).toBe(2);
  });

  it('🔴 CANLILIĞI BİLİNMEYEN gelir SAYILMAZ — "bilinmiyor" ile "canlı" aynı şey değildir', () => {
    const r = hesaplaAbonelikGeliri(
      [odemeli(ULTIMATE, 1), bilinmeyenCanlilik(ULTIMATE, 2)],
      SIMDI,
    );
    expect(r.paidActive).toBe(1);
    expect(r.unknownLivenessActive).toBe(1);
    expect(r.mrrUsd).toBe(USD_BY_APPLE_PRODUCT_ID[ULTIMATE]);
  });

  it('🔴 HİÇBİR SATIR DÜŞMEZ — üç kova + hediye, payda MUTABIK', () => {
    const r = hesaplaAbonelikGeliri(
      [
        odemeli(ULTIMATE, 1),
        sandbox(BASIC, 2),
        bilinmeyenCanlilik(PRO, 3),
        hediye(BASIC),
      ],
      SIMDI,
    );
    // Ödemeli üçe ayrıldı ve toplamları ödemeli sayısını verir.
    expect(r.paidActive + r.sandboxActive + r.unknownLivenessActive).toBe(3);
    expect(r.giftedActive).toBe(1);
    expect(r.zombieActive).toBe(0);
  });

  it('🔴 TEK CANLI YOKKEN mrrUsd=0 bir KUSUR DEĞİL — not bunu SÖYLER', () => {
    const r = hesaplaAbonelikGeliri([sandbox(ULTIMATE, 1), bilinmeyenCanlilik(BASIC, 2)], SIMDI);
    expect(r.mrrUsd).toBe(0);
    expect(r.paidActive).toBe(0);
    expect(r.mrrNote).toContain('CANLI ABONELİK GELİRİ YOK');
    expect(r.mrrNote).toContain('GERÇEK');
  });

  it('🔴 KOLONDAN SONRA canlılıksız yazılan satır BAĞIRIR — tarih artığı değil, yazma yolu susmuş', () => {
    const eski = hesaplaAbonelikGeliri(
      [odemeli(ULTIMATE, 1), bilinmeyenCanlilik(BASIC, 2)],
      SIMDI,
    );
    // Mazereti olan bilinmeyen sessizdir.
    expect(eski.unknownLivenessAfterColumn).toBe(0);
    expect(eski.mrrNote).toBeUndefined();

    const yeni = hesaplaAbonelikGeliri(
      [odemeli(ULTIMATE, 1), canliliksizYeni(BASIC, 2)],
      SIMDI,
    );
    expect(yeni.unknownLivenessAfterColumn).toBe(1);
    expect(yeni.mrrNote).toContain('yazma yolu susmuş');
  });

  it('SANDBOX bir ZOMBİ ise iki kez sayılmaz — zombi elemesi ÖNCE koşar', () => {
    const r = hesaplaAbonelikGeliri(
      [{ ...sandbox(ULTIMATE, 1), expiresAt: GECMIS }],
      SIMDI,
    );
    expect(r.zombieActive).toBe(1);
    expect(r.sandboxActive).toBe(0);
    expect(r.paidActive).toBe(0);
  });
});

describe('🔴 YAZMA YOLU canlılığı DÜŞÜRMEZ (yapısal — saf fonksiyon bunu göremez)', () => {
  /**
   * Kusurun kendisi buydu: adaptör `isTest`i HESAPLIYOR, tek seferlik yol
   * `Purchase.isTest`e YAZIYOR, abonelik yolu aynı `validationResult`ı elinde
   * tutup alanı DÜŞÜRÜYORDU. Saf fonksiyon testleri bu düşmeyi göremez —
   * onlara satır zaten `isTest` ile gelir. O yüzden kaynak metni çivilenir.
   *
   * ⚠ Yorumlar AYIKLANIR: bir yorumun kusuru ANLATMASI, kodun onu yapması
   * değildir ([[feedback_yorum_kodu_taklit_eder]]).
   */
  const yorumsuz = (yol: string): string =>
    readFileSync(resolve(__dirname, yol), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .filter(l => !l.trim().startsWith('//'))
      .join('\n');

  const YOLLAR = [
    '../../src/features/subscription/subscription-purchase.service.ts',
    '../../src/features/subscription/subscription-restore.service.ts',
  ];

  const say = (src: string, parca: string): number => src.split(parca).length - 1;

  it('DOĞRULANMIŞ işlem kimliği yazan HER satır canlılığını da yazar', () => {
    // ⚠ KURAL ANLAMLA ÇİVİLENDİ, SAYIYLA DEĞİL. İlk denemede "create/update
    // sayısı = isTest sayısı" yazacaktım; ölçünce satın alma servisinde ÜÇ
    // yazma noktası çıktı ve üçüncüsü yalnız `grantAnchorAt` güncelliyor —
    // canlılık İSTEMEZ. Ham sayı yanlış bir ihlal üretecekti
    // ([[feedback_ham_sayi_yaniltir]]). Doğru çapa: bir satır DOĞRULAMA
    // sonucundan işlem kimliğini yazıyorsa, aynı sonucun canlılığını da yazar.
    for (const yol of YOLLAR) {
      const src = yorumsuz(yol);
      const kimlik = say(src, 'latestTransactionId: validationResult.transactionId');
      const canlilik = say(src, 'isTest: validationResult.isTest');
      // VAKUM: dosya gerçekten abonelik yazıyor mu — yoksa "0 = 0" körlüktür.
      expect(kimlik).toBeGreaterThan(0);
      expect(canlilik).toBe(kimlik);
    }
  });

  it('🔴 `isTest` SABİT bir değerle yazılmaz — canlılık uydurulamaz', () => {
    for (const yol of YOLLAR) {
      const src = yorumsuz(yol);
      expect(/isTest:\s*(true|false)\b/.test(src)).toBe(false);
    }
  });
});
