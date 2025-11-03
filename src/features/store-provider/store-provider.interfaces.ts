import { PaymentProvider } from '@prisma/client';

export interface IStoreProduct {
  providerProductId: string;
  name: string;
  priceCurrencyCode: string;
  priceAmountMicros: string | number;
}

export interface IValidationResult {
  success: boolean;
  transactionId: string;
  productId: string;
  originalTransactionId?: string;
  isValid: boolean;
  isTest?: boolean;
  error?: string;
}

export interface IStoreAdapter {
  getProducts(): Promise<IStoreProduct[]>;
  getProduct(productId: string): Promise<IStoreProduct | null>;

  validatePurchase(receiptToken: string, productId?: string): Promise<IValidationResult>;

  consumePurchase(purchaseToken: string): Promise<void>;
}

export interface IValidatePayload {
  provider: PaymentProvider;
  token: string;
  productId: string;
}
