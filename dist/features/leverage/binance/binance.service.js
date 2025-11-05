"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCurrentPrice = exports.binanceSpot = exports.BinanceService = void 0;
const axios_1 = __importDefault(require("axios"));
const zod_1 = require("zod");
const logger_1 = __importDefault(require("../../../core/config/logger"));
const library_1 = require("@prisma/client/runtime/library");
// import { DerivativesTradingUsdsFutures } from '@binance/derivatives-trading-usds-futures'; // SİLDİK
// --- Config ---
const BINANCE_BASE_URL = process.env.BINANCE_BASE_URL?.trim() || 'https://api.binance.com'; // spot default
// futures için: https://fapi.binance.com
const TIMEOUT_MS = Number(process.env.BINANCE_TIMEOUT_MS || 4000);
const MAX_RETRIES = Number(process.env.BINANCE_MAX_RETRIES || 2);
// --- Zod response schema ---
const BookTickerSchema = zod_1.z.object({
    symbol: zod_1.z.string(),
    bidPrice: zod_1.z.string(),
    askPrice: zod_1.z.string(),
});
// --- Service ---
class BinanceService {
    http; // private client: DerivativesTradingUsdsFutures; // SİLDİK
    constructor(baseURL = BINANCE_BASE_URL) {
        this.http = axios_1.default.create({
            baseURL,
            timeout: TIMEOUT_MS,
            headers: {
                'User-Agent': 'CryptoHighway-Backend/1.0',
            },
        }); // this.client = new DerivativesTradingUsdsFutures({ ... }); // SİLDİK
    } /**
     * BookTicker üzerinden mid price = (bid + ask) / 2
     * Spot:  GET /api/v3/ticker/bookTicker?symbol=BTCUSDT
     * (Artık sadece Spot'u destekliyor)
     */
    async getMidPrice(symbol) {
        const sym = symbol.toUpperCase(); // const path = this.isFutures() ? ... : ...; // SİLDİK
        const path = '/api/v3/ticker/bookTicker'; // Sadece Spot yolu
        let attempt = 0;
        while (true) {
            try {
                const { data } = await this.http.get(path, { params: { symbol: sym } });
                const parsed = BookTickerSchema.parse(data);
                const bid = Number(parsed.bidPrice);
                const ask = Number(parsed.askPrice);
                if (!isFinite(bid) || !isFinite(ask) || bid <= 0 || ask <= 0) {
                    throw new Error(`Invalid bid/ask: bid=${parsed.bidPrice} ask=${parsed.askPrice}`);
                }
                const mid = (bid + ask) / 2;
                return mid;
            }
            catch (err) {
                // ... (Hata loglama kısmı aynı kalabilir)
                attempt++;
                const code = err?.code || err?.response?.status || 'UNKNOWN';
                logger_1.default.warn('Binance getMidPrice failed', {
                    symbol: sym,
                    attempt,
                    code,
                    message: err?.message,
                });
                if (attempt > MAX_RETRIES) {
                    throw new Error(`Failed to fetch mid price for ${sym}: ${err?.message || 'unknown error'}`);
                }
                await new Promise(r => setTimeout(r, 150 * attempt));
            }
        }
    } /**
     * Son işlem fiyatı (opsiyonel yardımcı)
     * Spot:  GET /api/v3/ticker/price?symbol=BTCUSDT
     */
    async getLastPrice(symbol) {
        const sym = symbol.toUpperCase(); // const path = this.isFutures() ? ... : ...; // SİLDİK
        const path = '/api/v3/ticker/price'; // Sadece Spot yolu
        const { data } = await this.http.get(path, { params: { symbol: sym } });
        const price = Number((data && data.price) ?? NaN);
        if (!isFinite(price) || price <= 0) {
            throw new Error(`Invalid last price for ${sym}: ${JSON.stringify(data)}`);
        }
        return price;
    } // private isFutures() { ... } // SİLDİK (Artık gerek yok)
}
exports.BinanceService = BinanceService;
// --- Factory helpers ---
exports.binanceSpot = new BinanceService('https://api.binance.com');
// export const binanceFutures = new BinanceService('https://fapi.binance.com'); // SİLDİK
const getCurrentPrice = async (symbol) => {
    const midPrice = await exports.binanceSpot.getMidPrice(symbol);
    return new library_1.Decimal(midPrice);
};
exports.getCurrentPrice = getCurrentPrice;
//# sourceMappingURL=binance.service.js.map