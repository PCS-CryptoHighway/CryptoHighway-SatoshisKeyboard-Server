"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.StoreProviderService = void 0;
const client_1 = require("@prisma/client");
const logger_1 = __importDefault(require("../../core/config/logger"));
const apple_adapter_1 = require("./apple.adapter");
class StoreProviderService {
    adapters;
    constructor(googleAdapter, appleAdapter) {
        this.adapters = new Map();
        this.adapters.set(client_1.PaymentProvider.GOOGLE, googleAdapter);
        this.adapters.set(client_1.PaymentProvider.APPLE, appleAdapter);
    }
    async validate(payload) {
        const adapter = this.adapters.get(payload.provider);
        if (!adapter) {
            logger_1.default.error('Invalid payment provider', { provider: payload.provider });
            return {
                success: false,
                isValid: false,
                transactionId: payload.token,
                productId: payload.productId,
                error: 'Invalid payment provider',
            };
        }
        return adapter.validatePurchase(payload.token, payload.productId);
    }
    async consume(provider, token, productId) {
        const adapter = this.adapters.get(provider);
        if (adapter) {
            await adapter.consumePurchase(token, productId);
        }
    }
    async getProducts(provider) {
        const adapter = this.adapters.get(provider);
        return adapter ? adapter.getProducts() : [];
    }
    async getSubscriptionDetails(provider, token, productId) {
        const adapter = this.adapters.get(provider);
        if (!adapter)
            return null;
        return adapter.getSubscription(token, productId);
    }
    // Apple Store Adapter erişimi (signed payload doğrulaması apple.jws-verifier.ts'de)
    getAppleAdapter() {
        const adapter = this.adapters.get(client_1.PaymentProvider.APPLE);
        return adapter instanceof apple_adapter_1.AppleStoreAdapter ? adapter : undefined;
    }
}
exports.StoreProviderService = StoreProviderService;
//# sourceMappingURL=store-provider.service.js.map