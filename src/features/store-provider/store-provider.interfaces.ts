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
  /**
   * ÖDENEN GERÇEK TUTAR (milliunit) — Apple `JWSTransactionDecodedPayload`ta
   * VERİYOR, bu arayüz onu taşımıyordu ve tutar kayboluyordu. Katalog fiyatı
   * bir TAHMİNDİR: storefront'a göre değişir ve yükseltmede Apple ORANTILI
   * ücret alır. NULL/undefined = bilinmiyor (sıfır DEĞİL).
   */
  priceMilliunits?: number;
  /** ISO 4217 — `priceMilliunits` ile birlikte anlamlıdır. */
  priceCurrency?: string;
}

export interface ISubscriptionDetails {
  orderId: string;
  expiryTimeMillis: number;
  autoRenewing: boolean;
  priceCurrencyCode?: string;
  priceAmountMicros?: number;
  countryCode?: string;
}

export interface IStoreAdapter {
  getProducts(): Promise<IStoreProduct[]>;
  getProduct(productId: string): Promise<IStoreProduct | null>;

  validatePurchase(receiptToken: string, productId?: string): Promise<IValidationResult>;

  consumePurchase(purchaseToken: string, productId: string): Promise<void>;
  getSubscription(token: string, subscriptionId: string): Promise<ISubscriptionDetails | null>;
}

export interface IValidatePayload {
  provider: PaymentProvider;
  token: string;
  productId: string;
}
