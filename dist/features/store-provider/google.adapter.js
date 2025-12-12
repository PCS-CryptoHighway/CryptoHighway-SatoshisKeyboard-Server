"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.GoogleStoreAdapter = void 0;
const googleapis_1 = require("googleapis");
const path_1 = __importDefault(require("path"));
class GoogleStoreAdapter {
    publisher;
    packageName = 'com.pcs.cryptohighway';
    keyPath = path_1.default.resolve(__dirname, '../../../secrets/google-service-account.json');
    constructor() {
        const auth = new googleapis_1.google.auth.GoogleAuth({
            keyFile: this.keyPath,
            scopes: ['https://www.googleapis.com/auth/androidpublisher'],
        });
        this.publisher = googleapis_1.google.androidpublisher({
            version: 'v3',
            auth,
        });
    }
    async getProducts() {
        const response = await this.publisher.inappproducts.list({
            packageName: this.packageName,
        });
        return (response.data.inappproduct?.map(prod => ({
            providerProductId: prod.sku,
            name: prod.listings?.['en-US']?.title || 'Untitled',
            priceCurrencyCode: prod.defaultPrice?.currency || 'USD',
            priceAmountMicros: prod.defaultPrice?.priceMicros || 0,
        })) || []);
    }
    async getProduct(productId) {
        return null;
    }
    async validatePurchase(purchaseToken, productId) {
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
            return {
                success: true,
                isValid: true,
                transactionId: data.orderId,
                productId: productId,
                isTest: data.purchaseType === 0,
            };
        }
        catch (error) {
            return {
                success: false,
                isValid: false,
                transactionId: purchaseToken,
                productId: productId,
                error: error.message || 'Google validation failed',
            };
        }
    }
    async consumePurchase(purchaseToken, productId) {
        await this.publisher.purchases.products.consume({
            packageName: this.packageName,
            token: purchaseToken,
            productId: productId,
        });
    }
    async getSubscription(token, subscriptionId) {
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
        }
        catch (error) {
            return null;
        }
    }
}
exports.GoogleStoreAdapter = GoogleStoreAdapter;
//# sourceMappingURL=google.adapter.js.map