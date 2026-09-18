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
   * 🔴 SATIN ALMANIN SAHİBİ — Apple'ın İMZALADIĞI kullanıcı bağı (G-2).
   *
   * İstemci StoreKit'te `appAccountToken`u satın alma anında kendi kullanıcı
   * kimliğine set eder; Apple onu imzalı `JWSTransactionDecodedPayload`ta
   * geri verir. Bu arayüz onu **hiç taşımıyordu** ⇒ sunucu "bu işlem
   * gerçekten bu hesabın mı" sorusunu **soramıyordu**: geçerli bir
   * `transactionId`yi ele geçiren İLK çağıran ürünü sahiplenirdi.
   * `@@unique(provider, transactionId)` yalnız İKİNCİYİ durdurur — yani
   * hırsız önce davranırsa kazanır.
   *
   * ⚠ `undefined` = istemci set etmemiş (bugünkü iOS böyle). O hâlde kapı
   * REDDETMEZ, **ölçer** — zorunlu kılmak iOS'un o alanı göndermesine bağlı
   * ve bugünkü her satın almayı kırardı (T9: iOS bozulmaz).
   */
  appAccountToken?: string;
  /**
   * NEDEN DOĞDU BU İŞLEM — Apple imzalı yükte `PURCHASE` (oyuncu şimdi satın
   * aldı: ilk alım · yükseltme · lapse sonrası dönüş) ya da `RENEWAL`
   * (otomatik yenileme). 21.301: "bu bir YENİ ÖDEME mi" sorusu abonelik
   * satırının durumundan cevaplanıyordu ve Apple bildirimi satırı ödemeden
   * ÖNCE "etkin" yaptığında dönüş ödemesi ödülsüz kalıyordu. `undefined` =
   * bilinmiyor (eski yol davranışı korunur).
   */
  transactionReason?: string;
  /**
   * ÖDENEN GERÇEK TUTAR (milliunit) — Apple `JWSTransactionDecodedPayload`ta
   * VERİYOR, bu arayüz onu taşımıyordu ve tutar kayboluyordu. Katalog fiyatı
   * bir TAHMİNDİR: storefront'a göre değişir ve yükseltmede Apple ORANTILI
   * ücret alır. NULL/undefined = bilinmiyor (sıfır DEĞİL).
   */
  priceMilliunits?: number;
  /** ISO 4217 — `priceMilliunits` ile birlikte anlamlıdır. */
  priceCurrency?: string;
  /**
   * APPLE'IN İMZALI DÖNEM BİTİŞİ (ms) — `JWSTransactionDecodedPayload.expiresDate`.
   *
   * `priceMilliunits` ile BİREBİR aynı hikâye: Apple bunu ZATEN gönderiyor ama
   * bu arayüz taşımıyordu, dolayısıyla abonelik bitişi sunucuda `setMonth` ile
   * TAHMİN ediliyordu ve ay sonlarında gün taşırıyordu.
   *
   * Abonelik DIŞI üründe (consumable/non-renewing) Apple bunu göndermez →
   * `undefined`. `undefined` "bilinmiyor"dur, "şimdi" DEĞİL.
   */
  expiresAtMs?: number;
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
