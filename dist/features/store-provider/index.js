"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const google_adapter_1 = require("./google.adapter");
const apple_adapter_1 = require("./apple.adapter");
const mock_adapter_1 = require("./mock.adapter");
const store_provider_service_1 = require("./store-provider.service");
const logger_1 = __importDefault(require("../../core/config/logger"));
const isProduction = process.env.NODE_ENV === 'production';
let googleAdapter;
let appleAdapter;
if (isProduction) {
    logger_1.default.info('StoreProvider: Production modunda başlatıldı.');
    googleAdapter = new google_adapter_1.GoogleStoreAdapter();
    appleAdapter = new apple_adapter_1.AppleStoreAdapter();
}
else {
    logger_1.default.warn('StoreProvider: MOCK modunda başlatıldı. Tüm ödemeler sahtedir.');
    const mockAdapter = new mock_adapter_1.MockStoreAdapter();
    googleAdapter = mockAdapter;
    appleAdapter = mockAdapter;
}
const storeProviderService = new store_provider_service_1.StoreProviderService(googleAdapter, appleAdapter);
exports.default = storeProviderService;
__exportStar(require("./store-provider.interfaces"), exports);
//# sourceMappingURL=index.js.map