import {
  IStoreAdapter,
  IStoreProduct,
  ISubscriptionDetails,
  IValidationResult,
} from './store-provider.interfaces';
import logger from '../../core/config/logger';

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

  async getSubscription(productId: string): Promise<ISubscriptionDetails | null> {
    logger.debug('MOCK ADAPTER: getSubscription() çağrıldı.', { productId });
    return null;
  }
}
