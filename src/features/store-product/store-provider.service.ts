import { google as googleApis, androidpublisher_v3 } from 'googleapis';
import logger from '../../core/config/logger';
import axios from 'axios';
import jwt from 'jsonwebtoken';
import fs from 'fs';
import path from 'path';

interface IStoreProviderStrategy {
  getProducts(): Promise<{
    success: boolean;
    data?: androidpublisher_v3.Schema$InAppProduct[];
    error?: unknown;
  }>;
  getProduct(productId: string): Promise<{
    success: boolean;
    data?: androidpublisher_v3.Schema$InAppProduct;
    error?: unknown;
  }>;
}

class GooglePlayStrategy implements IStoreProviderStrategy {
  private readonly publisher: androidpublisher_v3.Androidpublisher;
  private readonly packageName = 'com.cryptohighway.app';
  private readonly keyPath: string = path.resolve(
    __dirname,
    '../../../secrets/google-service-account.json',
  );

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

  async getProducts() {
    try {
      logger.debug('Getting products from Google Play');
      const response = await this.publisher.inappproducts.list({
        packageName: this.packageName,
      });
      logger.debug('Products fetched from Google Play', {
        length: response.data.inappproduct?.length,
      });
      return { success: true, data: response.data.inappproduct };
    } catch (error) {
      logger.error('Error getting products from Google Play', { error });
      return { success: false, error };
    }
  }

  async getProduct(productId: string) {
    try {
      logger.debug('Getting product from Google Play', { productId });
      const response = await this.publisher.inappproducts.get({
        packageName: this.packageName,
        sku: productId,
      });
      logger.debug('Product fetched from Google Play', { productId });
      return { success: true, data: response.data };
    } catch (error) {
      logger.error('Error getting product from Google Play', { error });
      return { success: false, error };
    }
  }
}

class AppleStoreStrategy implements IStoreProviderStrategy {
  private readonly issuerId = process.env.APPLE_ISSUER_ID!;
  private readonly keyId = process.env.APPLE_KEY_ID!;
  private readonly keyPath = path.resolve(__dirname, '../../../secrets/AuthKey_APPLE_KEY_ID.p8');
  private readonly apiBase = 'https://api.appstoreconnect.apple.com/v1';

  private generateJWT(): string {
    const privateKey = fs.readFileSync(this.keyPath, 'utf8');
    const token = jwt.sign(
      {
        iss: this.issuerId,
        aud: 'appstoreconnect-v1',
      },
      privateKey,
      {
        algorithm: 'ES256',
        expiresIn: '5m',
        header: {
          alg: 'ES256',
          kid: this.keyId,
          typ: 'JWT',
        },
      },
    );

    return token;
  }

  async getProducts() {
    try {
      logger.debug('Getting products from Apple Store');

      const token = this.generateJWT();

      const response = await axios.get(`${this.apiBase}/inAppPurchases`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      logger.debug('Products fetched from Apple Store', {
        length: response.data.data?.length,
      });

      return { success: true, data: response.data.data };
    } catch (error) {
      logger.error('Error getting products from Apple Store', { error });
      return { success: false, error };
    }
  }

  async getProduct(productId: string) {
    try {
      logger.debug('Getting product from Apple Store', { productId });
      const token = this.generateJWT();
      const response = await axios.get(`${this.apiBase}/inAppPurchases/${productId}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      logger.debug('Product fetched from Apple Store', { productId });
      return { success: true, data: response.data };
    } catch (error) {
      logger.error('Error getting product from Apple Store', { error });
      return { success: false, error };
    }
  }
}

export const google = new GooglePlayStrategy();
export const apple = new AppleStoreStrategy();
