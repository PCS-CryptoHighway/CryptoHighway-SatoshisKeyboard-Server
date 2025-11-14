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

    const finalProductId = productId || receiptToken || 'mock_topup_10';

    return {
      success: true,
      isValid: true,
      transactionId: `mock_tx_${new Date().getTime()}`,
      productId: finalProductId,
      originalTransactionId: `mock_orig_tx_${new Date().getTime()}`,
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
