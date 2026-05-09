"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppleStoreAdapter = void 0;
const axios_1 = __importDefault(require("axios"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const app_store_server_library_1 = require("@apple/app-store-server-library");
const logger_1 = __importDefault(require("../../core/config/logger"));
const apple_jws_verifier_1 = require("./apple.jws-verifier");
class AppleStoreAdapter {
    issuerId;
    keyId;
    keyPath;
    bundleId = 'com.pcs.cryptohighway';
    apiAxiosInstance;
    verifyAxiosInstance;
    constructor() {
        this.issuerId = process.env.APPLE_ISSUER_ID;
        this.keyId = process.env.APPLE_KEY_ID;
        this.keyPath = path_1.default.resolve(__dirname, `../../../secrets/AuthKey_${this.keyId}.p8`);
        const isSandbox = process.env.APPLE_IAP === 'sandbox';
        // StoreKit V2 Base URL (Doğrusu 'inApps/v1' dir)
        const verifyBaseUrl = isSandbox
            ? 'https://api.storekit-sandbox.itunes.apple.com/inApps/v1'
            : 'https://api.storekit.itunes.apple.com/inApps/v1';
        logger_1.default.info(`Apple Store Adapter initialized in ${isSandbox ? 'SANDBOX' : 'PRODUCTION'} mode`);
        this.apiAxiosInstance = axios_1.default.create({
            baseURL: 'https://api.appstoreconnect.apple.com/v1',
        });
        this.verifyAxiosInstance = axios_1.default.create({
            baseURL: verifyBaseUrl,
        });
    }
    async getProducts() {
        logger_1.default.debug('Getting products from Apple Store');
        const token = this.generateJWT('appstoreconnect-v1');
        try {
            const response = await this.apiAxiosInstance.get('/inAppPurchases', {
                headers: { Authorization: `Bearer ${token}` },
                params: {
                    'filter[bundleId]': this.bundleId,
                    include: 'prices',
                },
            });
            logger_1.default.debug(`Products fetched from Apple Store: ${response.data.data?.length}`);
            return response.data.data.map((prod) => {
                const attributes = prod.attributes;
                return {
                    providerProductId: attributes.productId,
                    name: attributes.name,
                    priceCurrencyCode: 'N/A',
                    priceAmountMicros: 0,
                };
            });
        }
        catch (error) {
            logger_1.default.error('Error getting products from Apple Store', {
                error: error.response?.data || error.message,
            });
            return [];
        }
    }
    async getProduct(productId) {
        logger_1.default.warn('Apple.getProduct not fully implemented yet');
        return null;
    }
    async validatePurchase(transactionId) {
        logger_1.default.debug('Validating Apple transaction', { transactionId });
        const token = this.generateJWT('appstoreconnect-v1');
        try {
            const response = await this.verifyAxiosInstance.get(`/transactions/${transactionId}`, {
                headers: { Authorization: `Bearer ${token}` },
            });
            const signedTransactionInfo = response.data.signedTransactionInfo;
            // Apple'ın signed payload'u cert chain + signature ile doğrulanıp decode ediliyor.
            const transactionInfo = await (0, apple_jws_verifier_1.verifyAndDecodeTransaction)(signedTransactionInfo);
            return {
                success: true,
                isValid: true,
                transactionId: transactionInfo.transactionId ?? transactionId,
                productId: transactionInfo.productId ?? '',
                originalTransactionId: transactionInfo.originalTransactionId,
                isTest: transactionInfo.environment === app_store_server_library_1.Environment.SANDBOX,
            };
        }
        catch (error) {
            if (error instanceof apple_jws_verifier_1.VerificationException) {
                logger_1.default.error('[apple-adapter] signed transaction doğrulaması başarısız', {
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
            logger_1.default.error('Error validating Apple purchase', {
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
    async consumePurchase(purchaseToken, productId) {
        logger_1.default.debug('Apple.consumePurchase called, but no action is needed.', {
            purchaseToken,
            productId,
        });
        return Promise.resolve();
    }
    async getSubscription(token, subscriptionId) {
        return null;
    }
    generateJWT(audience) {
        const privateKey = fs_1.default.readFileSync(this.keyPath, 'utf8');
        const token = jsonwebtoken_1.default.sign({
            iss: this.issuerId,
            iat: Math.floor(Date.now() / 1000),
            exp: Math.floor(Date.now() / 1000) + 5 * 60,
            aud: audience,
            bid: this.bundleId,
        }, privateKey, {
            algorithm: 'ES256',
            header: {
                alg: 'ES256',
                kid: this.keyId,
                typ: 'JWT',
            },
        });
        return token;
    }
}
exports.AppleStoreAdapter = AppleStoreAdapter;
//# sourceMappingURL=apple.adapter.js.map