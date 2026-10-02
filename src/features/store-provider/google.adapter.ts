import { google as googleApis, androidpublisher_v3 } from 'googleapis';
import {
  IStoreAdapter,
  IStoreProduct,
  ISubscriptionDetails,
  IValidationResult,
} from './store-provider.interfaces';
import logger from '../../core/config/logger';
import { sirYolu } from '../../core/config/sir-klasoru';

/**
 * 🔴 G-4 · PAKET ADI TEK KAYNAKTAN (2026-08-30).
 *
 * Değer zaten burada sabitti ama `private` olduğu için Pub/Sub webhook'u onu
 * DOĞRULAYAMIYORDU — ve ikinci bir kopya yazmak, bir gün ayrışacak iki gerçek
 * üretirdi ([[feedback_muhur_kapsami_tiptir]]). Dışa açıldı; webhook AYNI
 * sabiti okuyor.
 */
export const GOOGLE_PACKAGE_NAME = 'com.pcs.cryptohighway';

export class GoogleStoreAdapter implements IStoreAdapter {
  private readonly publisher: androidpublisher_v3.Androidpublisher;
  private readonly packageName = GOOGLE_PACKAGE_NAME;
  private readonly keyPath: string = sirYolu('google-service-account.json');
  constructor() {
    const auth = new googleApis.auth.GoogleAuth({
      keyFile: this.keyPath,
      scopes: ['https://www.googleapis.com/auth/androidpublisher'],
    });

    this.publisher = googleApis.androidpublisher({
      version: 'v3',
      auth,
    });
  }

  async getProducts(): Promise<IStoreProduct[]> {
    const response = await this.publisher.inappproducts.list({
      packageName: this.packageName,
    });

    return (
      response.data.inappproduct?.map(prod => ({
        providerProductId: prod.sku!,
        name: prod.listings?.['en-US']?.title || 'Untitled',
        priceCurrencyCode: prod.defaultPrice?.currency || 'USD',
        priceAmountMicros: prod.defaultPrice?.priceMicros || 0,
      })) || []
    );
  }

  async getProduct(productId: string): Promise<IStoreProduct | null> {
    return null;
  }

  async validatePurchase(purchaseToken: string, productId: string): Promise<IValidationResult> {
    try {
      const response = await this.publisher.purchases.products.get({
        packageName: this.packageName,
        productId: productId,
        token: purchaseToken,
      });

      const data = response.data;
      const purchaseState = data.purchaseState;

      if (purchaseState !== 0) {
        return {
          success: false,
          isValid: false,
          transactionId: data.orderId || purchaseToken,
          productId: productId,
          error: `Purchase state is not valid (${purchaseState})`,
        };
      }

      // 🔴 `data.orderId!` İDİ — VE `!` DENETLEMEZ, SUSTURUR
      // (D-4, 2026-08-31 · [[feedback_cast_iddiadir]]).
      //
      // Google geçerli bir satın almada `orderId` göndermeyebilir (test
      // satın almaları, bazı promosyon/abonelik akışları). O durumda
      // `undefined` ZORUNLU bir kolona gidiyordu ⇒ Prisma patlıyor ⇒
      // **para alınmış, ürün teslim edilmemiş**. Bu, deponun kayıtlı en
      // pahalı sınıfı ve `PurchaseIncident` tam bunun için var.
      //
      // 🪞 VE DOĞRU CEVAP ZATEN AYNI DOSYADAYDI: üç satır yukarıdaki
      // BAŞARISIZLIK dalı `data.orderId || purchaseToken` yazıyor. Aynı
      // alan, aynı fonksiyon, iki farklı muamele — biri güvenli, biri
      // susturulmuş. `purchaseToken` satın alma başına benzersizdir, yani
      // meşru bir işlem kimliğidir; uydurma bir değer DEĞİL.
      //
      // ⇒ İki dal tek sözlüğe indi. Ve düşüş SESSİZ değil: yedeğe düşüldüğü
      // an ölçülebilsin diye loglanır.
      if (!data.orderId) {
        logger.warn('google.validate.orderId_yok', {
          productId,
          // ⚠ `purchaseToken` bir YETKİDİR — değeri loglanmaz (K-9 dersi).
          yedegeDusuldu: true,
        });
      }
      return {
        success: true,
        isValid: true,
        transactionId: data.orderId || purchaseToken,
        productId: productId,
        isTest: data.purchaseType === 0,
        // Android A-4 (M2 · S2-e, add-only): Play `obfuscatedExternalAccountId`
        // Apple `appAccountToken`un ikizidir — istemci satın alma anında
        // `hesapJetonu(uid)` yazar, Google imzalı cevapta geri verir;
        // `purchase.service` sahiplik kapısı (`jetonBuHesabinMi`) okur.
        // Yoksa `undefined`: kapı "kanıt yok" sayar, REDDETMEZ (ölçer).
        appAccountToken: data.obfuscatedExternalAccountId ?? undefined,
      };
    } catch (error: any) {
      return {
        success: false,
        isValid: false,
        transactionId: purchaseToken,
        productId: productId,
        error: error.message || 'Google validation failed',
      };
    }
  }

  async consumePurchase(purchaseToken: string, productId: string): Promise<void> {
    await this.publisher.purchases.products.consume({
      packageName: this.packageName,
      token: purchaseToken,
      productId: productId,
    });
  }

  /**
   * Tek seferlik ürün ACKNOWLEDGE (consume DEĞİL) — Play sahipliği korur,
   * aynı paketin ikinci satın alması Play'de açılmaz (PLAY-PARA, 2026-10-01).
   * Onaylanmayan alım Google tarafından 3 gün içinde iade edilir.
   */
  async acknowledgePurchase(purchaseToken: string, productId: string): Promise<void> {
    await this.publisher.purchases.products.acknowledge({
      packageName: this.packageName,
      token: purchaseToken,
      productId: productId,
    });
  }

  async getSubscription(
    token: string,
    subscriptionId: string,
  ): Promise<ISubscriptionDetails | null> {
    try {
      const response = await this.publisher.purchases.subscriptions.get({
        packageName: this.packageName,
        subscriptionId: subscriptionId,
        token: token,
      });

      const data = response.data;

      return {
        orderId: data.orderId || '',
        expiryTimeMillis: parseInt(data.expiryTimeMillis || '0', 10),
        autoRenewing: data.autoRenewing || false,
        priceCurrencyCode: data.priceCurrencyCode || 'USD',
        priceAmountMicros: parseInt(data.priceAmountMicros || '0', 10),
        countryCode: data.countryCode || 'US',
      };
    } catch (error: any) {
      return null;
    }
  }
}
