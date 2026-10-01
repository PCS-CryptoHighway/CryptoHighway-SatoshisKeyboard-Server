import {
  IStoreAdapter,
  ISubscriptionDetails,
  IValidatePayload,
  IValidationResult,
} from './store-provider.interfaces';
import { PaymentProvider } from '@prisma/client';
import logger from '../../core/config/logger';
import { AppleStoreAdapter } from './apple.adapter';

export class StoreProviderService {
  private adapters: Map<PaymentProvider, IStoreAdapter>;

  constructor(googleAdapter: IStoreAdapter, appleAdapter: IStoreAdapter) {
    this.adapters = new Map();
    this.adapters.set(PaymentProvider.GOOGLE, googleAdapter);
    this.adapters.set(PaymentProvider.APPLE, appleAdapter);
  }

  async validate(payload: IValidatePayload): Promise<IValidationResult> {
    const adapter = this.adapters.get(payload.provider);

    if (!adapter) {
      logger.error('Invalid payment provider', { provider: payload.provider });
      return {
        success: false,
        isValid: false,
        transactionId: payload.token,
        productId: payload.productId,
        error: 'Invalid payment provider',
      };
    }

    return adapter.validatePurchase(payload.token, payload.productId);
  }
  async consume(provider: PaymentProvider, token: string, productId: string): Promise<void> {
    const adapter = this.adapters.get(provider);
    if (adapter) {
      await adapter.consumePurchase(token, productId);
    }
  }
  /**
   * Tek seferlik ürünü sağlayıcıda ONAYLA (tüketmeden). Karşılığı olmayan
   * sağlayıcıda (Apple) hiçbir şey yapmaz — Apple yolu consume ile kalır.
   */
  async acknowledge(provider: PaymentProvider, token: string, productId: string): Promise<void> {
    const adapter = this.adapters.get(provider);
    if (adapter?.acknowledgePurchase) {
      await adapter.acknowledgePurchase(token, productId);
    }
  }
  async getProducts(provider: PaymentProvider) {
    const adapter = this.adapters.get(provider);
    return adapter ? adapter.getProducts() : [];
  }
  async getSubscriptionDetails(
    provider: PaymentProvider,
    token: string,
    productId: string,
  ): Promise<ISubscriptionDetails | null> {
    const adapter = this.adapters.get(provider);
    if (!adapter) return null;
    return adapter.getSubscription(token, productId);
  }

  // Apple Store Adapter erişimi (signed payload doğrulaması apple.jws-verifier.ts'de)
  getAppleAdapter(): AppleStoreAdapter | undefined {
    const adapter = this.adapters.get(PaymentProvider.APPLE);
    return adapter instanceof AppleStoreAdapter ? adapter : undefined;
  }
}
