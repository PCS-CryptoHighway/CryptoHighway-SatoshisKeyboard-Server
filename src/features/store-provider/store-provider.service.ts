import { IStoreAdapter, IValidatePayload, IValidationResult } from './store-provider.interfaces';
import { PaymentProvider } from '@prisma/client';
import logger from '../../core/config/logger';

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
  async consume(provider: PaymentProvider, token: string): Promise<void> {
    const adapter = this.adapters.get(provider);
    if (adapter) {
      await adapter.consumePurchase(token);
    }
  }
  async getProducts(provider: PaymentProvider) {
    const adapter = this.adapters.get(provider);
    return adapter ? adapter.getProducts() : [];
  }
}
