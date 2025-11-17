"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MockStoreAdapter = void 0;
const logger_1 = __importDefault(require("../../core/config/logger"));
class MockStoreAdapter {
    mockProducts = [
        {
            providerProductId: 'mock_topup_10',
            name: 'Mock 10 Kredi',
            priceCurrencyCode: 'TRY',
            priceAmountMicros: 10000000,
        },
        {
            providerProductId: 'mock_item_sword',
            name: 'Mock Kılıç',
            priceCurrencyCode: 'TRY',
            priceAmountMicros: 5000000,
        },
    ];
    constructor() {
        logger_1.default.warn('-----------------------------------------');
        logger_1.default.warn('*** MOCK STORE ADAPTER AKTİF ***');
        logger_1.default.warn('*** Hiçbir satın alma gerçek değil ***');
        logger_1.default.warn('-----------------------------------------');
    }
    async getProducts() {
        logger_1.default.debug('MOCK ADAPTER: getProducts() çağrıldı.');
        return this.mockProducts;
    }
    async getProduct(productId) {
        logger_1.default.debug('MOCK ADAPTER: getProduct() çağrıldı.', { productId });
        return this.mockProducts.find(p => p.providerProductId === productId) || null;
    }
    async validatePurchase(receiptToken, productId) {
        logger_1.default.debug('MOCK ADAPTER: validatePurchase() çağrıldı.', {
            receiptToken,
            productId,
        });
        if (receiptToken.includes('fail') || receiptToken.includes('invalid')) {
            logger_1.default.warn('MOCK ADAPTER: Başarısız satın alım simülasyonu.');
            return {
                success: false,
                isValid: false,
                transactionId: `mock_failed_tx_${new Date().getTime()}`,
                productId: productId || 'unknown',
                error: 'Mock Error: Token "fail" veya "invalid" içeriyor.',
            };
        }
        logger_1.default.info('MOCK ADAPTER: Başarılı satın alım simülasyonu.');
        const finalProductId = productId || receiptToken || 'mock_topup_10';
        return {
            success: true,
            isValid: true,
            transactionId: `mock_tx_${new Date().getTime()}`,
            productId: finalProductId,
            originalTransactionId: `mock_orig_tx_${new Date().getTime()}`,
            isTest: true,
        };
    }
    async consumePurchase(purchaseToken) {
        logger_1.default.debug('MOCK ADAPTER: consumePurchase() çağrıldı.', { purchaseToken });
        return Promise.resolve();
    }
    async getSubscription(productId) {
        logger_1.default.debug('MOCK ADAPTER: getSubscription() çağrıldı.', { productId });
        return null;
    }
}
exports.MockStoreAdapter = MockStoreAdapter;
//# sourceMappingURL=mock.adapter.js.map