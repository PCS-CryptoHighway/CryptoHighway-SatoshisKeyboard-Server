import {
  IStoreAdapter,
  IStoreProduct,
  ISubscriptionDetails,
  IValidationResult,
} from './store-provider.interfaces';
import logger from '../../core/config/logger';

/**
 * MOCK'UN SİMÜLASYON SÖZLEŞMESİ — tanınan receipt desenleri (K-8, 2026-08-29).
 *
 * Mock sağlayıcı FAIL-CLOSED çalışır: bu listedeki bir desene uymayan receipt
 * GEÇERLİ SAYILMAZ. Liste tek yerde durur ve yeni bir simülasyon öneki eklemek
 * onu buraya yazmayı gerektirir — sözleşme sessizce genişleyemez.
 *
 * | Desen        | Ne simüle eder                                        |
 * |--------------|-------------------------------------------------------|
 * | `valid`      | düz başarılı satın alma                               |
 * | `tx:…`       | DETERMİNİSTİK transactionId (replay/idempotency yolu) |
 * | `tx_…`       | iade ve consumption fixture'ları                      |
 * | `test_…`     | süitin ürettiği DİNAMİK fixture'lar (`test_tx_item_…`) |
 * | `mismatch:…` | sağlayıcının BAŞKA bir ürün döndürmesi (bütünlük kapısı) |
 * | `redownload:ilk:işlem` | tek seferlik ürünün TEKRAR İNDİRMESİ: yeni işlem, AYNI ilk işlem (21.300) |
 * | `mock…`      | genel, açıkça mock olduğu belli senaryolar            |
 *
 * ⚠ `fail`/`invalid` içeren receipt'ler bu listeden ÖNCE reddedilir — onlar
 * başarısızlığı KASITLI olarak sürmek içindir ve sözleşmenin parçasıdır.
 */
export const MOCK_TANINAN_DESENLER: readonly RegExp[] = [
  /^valid$/,
  /^tx:/,
  /^tx_/,
  /^test_/,
  /^mismatch:/,
  /^redownload:[^:]+:[^:]+$/,
  /^mock/,
  // KARAR 19b — "sağlayıcıya ulaşılamadı" simülasyonu: `transient:<kimlik>`
  // → success:false + transient:true; transactionId `mock_tx:<kimlik>` ile
  // AYNI kimliği taşır, yani sonra `tx:<kimlik>` ile gelen başarılı deneme
  // gerçekte olduğu gibi aynı işlemdir (Apple'ın işlemi değişmez, erişimi değişir).
  /^transient:/,
];

export class MockStoreAdapter implements IStoreAdapter {
  private mockProducts: IStoreProduct[] = [
    {
      providerProductId: 'mock_topup_10',
      name: 'Mock 10 Kredi',
      priceCurrencyCode: 'TRY',
      priceAmountMicros: 10000000,
    },
    {
      providerProductId: 'mock_item_sword',
      name: 'Mock Kılıç',
      priceCurrencyCode: 'TRY',
      priceAmountMicros: 5000000,
    },
  ];

  constructor() {
    logger.warn('-----------------------------------------');
    logger.warn('*** MOCK STORE ADAPTER AKTİF ***');
    logger.warn('*** Hiçbir satın alma gerçek değil ***');
    logger.warn('-----------------------------------------');
  }

  async getProducts(): Promise<IStoreProduct[]> {
    logger.debug('MOCK ADAPTER: getProducts() çağrıldı.');
    return this.mockProducts;
  }

  async getProduct(productId: string): Promise<IStoreProduct | null> {
    logger.debug('MOCK ADAPTER: getProduct() çağrıldı.', { productId });
    return this.mockProducts.find(p => p.providerProductId === productId) || null;
  }

  async validatePurchase(receiptToken: string, productId?: string): Promise<IValidationResult> {
    logger.debug('MOCK ADAPTER: validatePurchase() çağrıldı.', {
      receiptToken,
      productId,
    });

    if (receiptToken.includes('fail') || receiptToken.includes('invalid')) {
      logger.warn('MOCK ADAPTER: Başarısız satın alım simülasyonu.');
      return {
        success: false,
        isValid: false,
        transactionId: `mock_failed_tx_${new Date().getTime()}`,
        productId: productId || 'unknown',
        error: 'Mock Error: Token "fail" veya "invalid" içeriyor.',
      };
    }

    // 🔴 K-8 · FAIL-CLOSED (2026-08-29) — MOCK ARTIK HER ŞEYE "EVET" DEMİYOR.
    //
    // Eski kural şuydu: "fail"/"invalid" içermeyen HER receipt geçerli. Yani
    // rastgele bir dize — `"a"`, `""`, kopyalanmış bir JSON parçası, bir
    // saldırganın uydurduğu herhangi bir şey — bedava ürün alıyordu. Adapter
    // seçimi fail-closed yapıldı (index.ts) ama mock'un KENDİSİ hâlâ
    // fail-open olsaydı, allowlist'teki bir ortama sızan her istek yine
    // bedava grant üretirdi. İki kapı birlikte kapanır.
    //
    // Yeni kural: mock yalnız KENDİ SİMÜLASYON SÖZLEŞMESİNİ tanır. Desen
    // listesi burada TEK yerde durur; yeni bir simülasyon öneki eklemek onu
    // buraya yazmayı gerektirir — sessizce genişleyemez.
    if (!MOCK_TANINAN_DESENLER.some(d => d.test(receiptToken))) {
      logger.warn('MOCK ADAPTER: TANINMAYAN receipt REDDEDİLDİ (fail-closed).', {
        productId,
        uzunluk: receiptToken.length,
      });
      return {
        success: false,
        isValid: false,
        transactionId: `mock_rejected_tx_${new Date().getTime()}`,
        productId: productId || 'unknown',
        error:
          'Mock Error: receipt tanınan bir simülasyon desenine uymuyor. ' +
          'Mock sağlayıcı FAIL-CLOSED çalışır — bilinmeyen makbuz geçerli sayılmaz.',
      };
    }

    const transientPrefix = 'transient:';
    if (receiptToken.startsWith(transientPrefix)) {
      const kimlik = receiptToken.slice(transientPrefix.length) || 'gecici';
      logger.warn('MOCK ADAPTER: GEÇİCİ sağlayıcı hatası simülasyonu (doğrulama sonuçsuz).', { kimlik });
      return {
        success: false,
        isValid: false,
        transient: true,
        transactionId: `mock_tx:${kimlik}`,
        productId: productId || 'unknown',
        error: 'Mock: sağlayıcıya ulaşılamadı (5xx/ağ) — işlem geçersiz DEĞİL, sorulamadı.',
      };
    }

    logger.info('MOCK ADAPTER: Başarılı satın alım simülasyonu.');

    // 🔴 UYUŞMAZLIK SİMÜLASYONU (2026-08-16) — bir KAPININ ÇİVİSİ İÇİN.
    //
    // `purchase.service.ts:329` şu bütünlük kapısını taşıyor: Apple'ın imzalı
    // transaction'ından dönen GERÇEK productId, istemcinin iddia ettiği ürünle
    // aynı olmalı. Yoksa ucuz bir GERÇEK makbuzla pahalı ürün talep edilebilir
    // (fraud grant) — kataloğun en pahalı ürünü $44.99, en ucuzu $0.99.
    //
    // Ama bu mock, istenen productId'yi AYNEN geri döndürüyordu: kapı test
    // ortamında ateşlenmesi İMKÂNSIZDI. Yani koruma vardı ama ÇİVİSİ YOKTU —
    // bir refactor onu silse bütün süit yine yeşil kalırdı.
    //
    // `mismatch:<gerçekÜrün>` öneki, Apple'ın BAŞKA bir ürün döndürdüğü
    // durumu sürülebilir kılar. Ev deseni korunuyor (`fail`/`invalid`/`tx:`
    // önekleriyle aynı mantık); diğer receipt'lerde davranış AYNEN.
    const mismatchPrefix = 'mismatch:';
    if (receiptToken.startsWith(mismatchPrefix)) {
      const gercekUrun = receiptToken.slice(mismatchPrefix.length) || 'mock_other_product';
      logger.warn('MOCK ADAPTER: ÜRÜN UYUŞMAZLIĞI simülasyonu.', {
        istenen: productId,
        saglayicininDondurdugu: gercekUrun,
      });
      return {
        success: true,
        isValid: true,
        transactionId: `mock_mismatch_${gercekUrun}`,
        productId: gercekUrun, // ← istenenden FARKLI
        originalTransactionId: `orig_mock_mismatch_${gercekUrun}`,
        isTest: true,
      };
    }

    // TEKRAR İNDİRME (2026-09-18 · 21.300): `redownload:<ilk>:<işlem>` — tek
    // seferlik bir ürün yeniden "alındığında" Apple ESKİ hakkı yeni bir
    // transactionId ile ama AYNI originalTransactionId ile döndürür (para
    // almaz). Bu mock o durumu HİÇ üretemiyordu: öneksiz yolda ilk işlem de
    // yeni doğuyor. Sonuç: tek seferlik paketin sınırsız kez verilmesi test
    // ortamında görünmezdi ve canlıda TestFlight'ta bulundu.
    const redownloadPrefix = 'redownload:';
    if (receiptToken.startsWith(redownloadPrefix)) {
      const [ilk, islem] = receiptToken.slice(redownloadPrefix.length).split(':');
      return {
        success: true,
        isValid: true,
        transactionId: `mock_rd_tx_${islem}`,
        productId: productId || receiptToken,
        originalTransactionId: `mock_rd_tx_${ilk}`,
        isTest: true,
      };
    }

    const finalProductId = productId || receiptToken || 'mock_topup_10';

    // İdempotency testleri için DETERMİNİSTİK yol: receipt "tx:" önekiyle
    // gelirse transactionId sabit türetilir (gerçek Apple aynı receipt için
    // aynı transactionId döner — replay senaryosu ancak böyle sürülebilir).
    // Diğer tüm receipt'lerde eski Date.now davranışı AYNEN (sıfır regresyon).
    const deterministic = receiptToken.startsWith('tx:');
    const txBase = deterministic ? `mock_${receiptToken}` : `mock_tx_${new Date().getTime()}`;

    return {
      success: true,
      isValid: true,
      transactionId: txBase,
      productId: finalProductId,
      originalTransactionId: deterministic ? `orig_${txBase}` : `mock_orig_tx_${new Date().getTime()}`,
      isTest: true,
    };
  }

  async consumePurchase(purchaseToken: string): Promise<void> {
    logger.debug('MOCK ADAPTER: consumePurchase() çağrıldı.', { purchaseToken });
    return Promise.resolve();
  }

  async acknowledgePurchase(purchaseToken: string, productId: string): Promise<void> {
    logger.debug('MOCK ADAPTER: acknowledgePurchase() çağrıldı.', { purchaseToken, productId });
    return Promise.resolve();
  }

  async getSubscription(productId: string): Promise<ISubscriptionDetails | null> {
    logger.debug('MOCK ADAPTER: getSubscription() çağrıldı.', { productId });
    return null;
  }
}
