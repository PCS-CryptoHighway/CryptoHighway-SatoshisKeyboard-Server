import axios, { AxiosInstance } from 'axios';
import jwt from 'jsonwebtoken';
import fs from 'fs';
import path from 'path';
import { Environment } from '@apple/app-store-server-library';
import logger from '../../core/config/logger';
import {
  IStoreAdapter,
  IStoreProduct,
  ISubscriptionDetails,
  IValidationResult,
} from './store-provider.interfaces';
import { verifyAndDecodeTransaction, VerificationException } from './apple.jws-verifier';

export class AppleStoreAdapter implements IStoreAdapter {
  private readonly issuerId: string;
  private readonly keyId: string;
  private readonly keyPath: string;
  private readonly bundleId: string = 'com.pcs.cryptohighway';
  private readonly apiAxiosInstance: AxiosInstance;
  private readonly verifyAxiosInstance: AxiosInstance;

  constructor() {
    this.issuerId = process.env.APPLE_ISSUER_ID!;
    this.keyId = process.env.APPLE_KEY_ID!;
    this.keyPath = path.resolve(__dirname, `../../../secrets/AuthKey_${this.keyId}.p8`);

    const isSandbox = process.env.APPLE_IAP === 'sandbox';
    
    // StoreKit V2 Base URL (Doğrusu 'inApps/v1' dir)
    const verifyBaseUrl = isSandbox
      ? 'https://api.storekit-sandbox.itunes.apple.com/inApps/v1'
      : 'https://api.storekit.itunes.apple.com/inApps/v1';

    logger.info(`Apple Store Adapter initialized in ${isSandbox ? 'SANDBOX' : 'PRODUCTION'} mode`);

    this.apiAxiosInstance = axios.create({
      baseURL: 'https://api.appstoreconnect.apple.com/v1',
    });

    this.verifyAxiosInstance = axios.create({
      baseURL: verifyBaseUrl,
    });
  }

  async getProducts(): Promise<IStoreProduct[]> {
    logger.debug('Getting products from Apple Store');
    const token = this.generateJWT('appstoreconnect-v1');

    try {
      const response = await this.apiAxiosInstance.get('/inAppPurchases', {
        headers: { Authorization: `Bearer ${token}` },
        params: {
          'filter[bundleId]': this.bundleId,
          include: 'prices',
        },
      });

      logger.debug(`Products fetched from Apple Store: ${response.data.data?.length}`);

      return response.data.data.map((prod: any) => {
        const attributes = prod.attributes;
        return {
          providerProductId: attributes.productId,
          name: attributes.name,
          priceCurrencyCode: 'N/A',
          priceAmountMicros: 0,
        };
      });
    } catch (error: any) {
      logger.error('Error getting products from Apple Store', {
        error: error.response?.data || error.message,
      });
      return [];
    }
  }

  async getProduct(productId: string): Promise<IStoreProduct | null> {
    logger.warn('Apple.getProduct not fully implemented yet');
    return null;
  }

  /**
   * Apple'ın GEÇİCİ hatası mı? (yeniden denemeye değer mi)
   *
   * `5000001` = GeneralInternalError. Apple'ın kendi belgesi bunun için
   * "retry the request" diyor. Ölçtük: sandbox'ta aynı işlem için
   * `/transactions` 8 denemenin yalnız 3'ünde, `/subscriptions` 6'sında
   * başarılı oldu — yani hata işlemle ilgili DEĞİL, sunucunun o anki hâliyle.
   */
  /**
   * Apple'a GET — geçici hatalarda üstel geri çekilmeyle yeniden dener.
   * Kalıcı hatalarda (401/403/404) İLK denemede vazgeçer: onları tekrarlamak
   * yalnız kullanıcıyı bekletir, sonucu değiştirmez.
   */
  private async getWithRetry(
    path: string,
    token: string,
    opts: { attempts: number; firstDelayMs: number; label: string; transactionId: string },
  ): Promise<any> {
    let lastError: any;
    for (let attempt = 1; attempt <= opts.attempts; attempt++) {
      try {
        const res = await this.verifyAxiosInstance.get(path, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (attempt > 1) {
          logger.info('[apple-adapter] geçici hata sonrası başarılı', {
            label: opts.label,
            transactionId: opts.transactionId,
            attempt,
          });
        }
        return res;
      } catch (error: any) {
        lastError = error;
        const retryable = AppleStoreAdapter.isRetryableAppleError(error);
        if (!retryable || attempt === opts.attempts) break;
        const delay = opts.firstDelayMs * Math.pow(2, attempt - 1);
        logger.warn('[apple-adapter] geçici Apple hatası — yeniden deneniyor', {
          label: opts.label,
          transactionId: opts.transactionId,
          attempt,
          status: error?.response?.status,
          errorCode: error?.response?.data?.errorCode,
          nextDelayMs: delay,
        });
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
    throw lastError;
  }

  private static isRetryableAppleError(error: any): boolean {
    const status = error?.response?.status;
    const code = error?.response?.data?.errorCode;
    if (code === 5000001) return true;
    if (typeof status === 'number' && status >= 500) return true;
    // Ağ katmanı (bağlantı sıfırlandı / zaman aşımı) — cevap yok.
    if (!error?.response && (error?.code === 'ECONNRESET' || error?.code === 'ETIMEDOUT')) {
      return true;
    }
    return false;
  }

  async validatePurchase(transactionId: string): Promise<IValidationResult> {
    logger.debug('Validating Apple transaction', { transactionId });

    const token = this.generateJWT('appstoreconnect-v1');

    try {
      // TEK DENEME YETMİYOR — CANLI ÖLÇÜLDÜ (2026-08-06).
      //
      // TestFlight'ta abonelik satın alınamıyordu. Sebep bizim kodumuz ya da
      // anahtarımız değildi: Apple sandbox'ı 5000001 ile ARALIKLI hata
      // veriyor (aynı işlem, aynı anahtar, 8 denemede 3 başarı). Biz tek
      // deneme yapıp 400 dönüyorduk; istemci `finishTransaction` çağıramıyor,
      // işlem kuyrukta kalıyor ve BİR SONRAKİ denemeyi de zehirliyordu.
      // Kullanıcı hiçbir şey satın alamaz hâle geliyordu.
      //
      // Toplam bütçe bilerek dar: istemcinin isteği 15 sn'de düşüyor, tek
      // çağrı ~200-500 ms. Dört deneme + kısa bekleme en kötü ihtimalle
      // ~2.5 sn eder ve başarı olasılığını %37'den ~%85'e çıkarır.
      const response = await this.getWithRetry(`/transactions/${transactionId}`, token, {
        attempts: 4,
        firstDelayMs: 150,
        label: 'transactions',
        transactionId,
      });

      const signedTransactionInfo = response.data.signedTransactionInfo;

      // Apple'ın signed payload'u cert chain + signature ile doğrulanıp decode ediliyor.
      const transactionInfo = await verifyAndDecodeTransaction(signedTransactionInfo);

      return {
        success: true,
        isValid: true,
        transactionId: transactionInfo.transactionId ?? transactionId,
        productId: transactionInfo.productId ?? '',
        originalTransactionId: transactionInfo.originalTransactionId,
        // G-2: Apple bunu ZATEN imzalı yükte gönderiyor; buraya kadar
        // taşınmıyordu ve sunucu satın almayı kullanıcıya bağlayamıyordu.
        appAccountToken: transactionInfo.appAccountToken,
        // Apple bunu ZATEN gönderiyor; buraya kadar taşınmıyordu.
        priceMilliunits: transactionInfo.price,
        priceCurrency: transactionInfo.currency,
        // Aynı gerekçe: Apple bunu ZATEN gönderiyor, buraya kadar taşınmıyordu.
        // Abonelik bitişi artık TAHMİN değil, İMZALI gerçek.
        expiresAtMs: transactionInfo.expiresDate,
        isTest: transactionInfo.environment === Environment.SANDBOX,
      };
    } catch (error: any) {
      if (error instanceof VerificationException) {
        logger.error('[apple-adapter] signed transaction doğrulaması başarısız', {
          transactionId,
          status: error.status,
          message: error.message,
        });
        return {
          success: false,
          isValid: false,
          transactionId,
          productId: '',
          error: `Apple signed payload doğrulaması başarısız (status=${error.status})`,
        };
      }

      logger.error('Error validating Apple purchase', {
        transactionId,
        error: error.response?.data || error.message,
      });

      if (error.response?.status === 404) {
        return {
          success: false,
          isValid: false,
          transactionId,
          productId: '',
          error: 'Transaction not found. (404)',
        };
      }

      return {
        success: false,
        isValid: false,
        transactionId,
        productId: '',
        error: error.response?.data?.errorMessage || error.message || 'Apple validation failed',
      };
    }
  }

  async consumePurchase(purchaseToken: string, productId: string): Promise<void> {
    logger.debug('Apple.consumePurchase called, but no action is needed.', {
      purchaseToken,
      productId,
    });
    return Promise.resolve();
  }

  async getSubscription(
    token: string,
    subscriptionId: string,
  ): Promise<ISubscriptionDetails | null> {
    return null;
  }

  /**
   * KALKAN §6-6 (2026-08-09) — CONSUMPTION_REQUEST cevabı: Apple "teslim
   * ettin mi, söyle" diye sorar (iade kararına girdi olur; 12 saat pencere).
   * PUT /inApps/v1/transactions/consumption/{transactionId}. Başarı 202.
   * Non-fatal: false döner, webhook akışını asla düşürmez.
   */
  async sendConsumptionInfo(
    transactionId: string,
    body: Record<string, unknown>,
  ): Promise<boolean> {
    const token = this.generateJWT('appstoreconnect-v1');
    try {
      await this.verifyAxiosInstance.put(`/transactions/consumption/${transactionId}`, body, {
        headers: { Authorization: `Bearer ${token}` },
      });
      logger.info('apple.consumption.sent', { transactionId });
      return true;
    } catch (error: any) {
      logger.warn('apple.consumption.failed', {
        transactionId,
        status: error?.response?.status,
        data: error?.response?.data,
      });
      return false;
    }
  }

  private generateJWT(audience: 'appstoreconnect-v1'): string {
    const privateKey = fs.readFileSync(this.keyPath, 'utf8');
    const token = jwt.sign(
      {
        iss: this.issuerId,
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 5 * 60,
        aud: audience,
        bid: this.bundleId,
      },
      privateKey,
      {
        algorithm: 'ES256',
        header: {
          alg: 'ES256',
          kid: this.keyId,
          typ: 'JWT',
        },
      }
    );
    return token;
  }

}
