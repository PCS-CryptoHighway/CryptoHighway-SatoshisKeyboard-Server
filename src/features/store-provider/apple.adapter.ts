import axios, { AxiosInstance } from 'axios';
import jwt from 'jsonwebtoken';
import fs from 'fs';
import path from 'path';
import logger from '../../core/config/logger';
import {
  IStoreAdapter,
  IStoreProduct,
  ISubscriptionDetails,
  IValidationResult,
} from './store-provider.interfaces';

interface AppleTransactionInfo {
  transactionId: string;
  originalTransactionId: string;
  productId: string;
  type:
    | 'Auto-Renewable Subscription'
    | 'Non-Consumable'
    | 'Consumable'
    | 'Non-Renewing Subscription';
  purchaseDate: number;
  quantity: number;
  environment: 'Sandbox' | 'Production';
}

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

  async validatePurchase(transactionId: string): Promise<IValidationResult> {
    logger.debug('Validating Apple transaction', { transactionId });

    const token = this.generateJWT('appstoreconnect-v1');

    try {
      const response = await this.verifyAxiosInstance.get(`/transactions/${transactionId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const signedTransactionInfo = response.data.signedTransactionInfo;

      const transactionInfo = this.decodeJWS<AppleTransactionInfo>(signedTransactionInfo);

      return {
        success: true,
        isValid: true,
        transactionId: transactionInfo.transactionId,
        productId: transactionInfo.productId,
        originalTransactionId: transactionInfo.originalTransactionId,
        isTest: transactionInfo.environment === 'Sandbox',
      };
    } catch (error: any) {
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

  private decodeJWS<T>(jws: string): T {
    const payload = jws.split('.')[1];
    if (!payload) {
      throw new Error('Invalid JWS token');
    }

    const decodedPayload = Buffer.from(payload, 'base64').toString('utf8');
    return JSON.parse(decodedPayload) as T;
  }
}
