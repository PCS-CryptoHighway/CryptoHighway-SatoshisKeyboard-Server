// src/integrations/binance/binance.service.ts
import axios, { AxiosInstance } from 'axios';
import { z } from 'zod';
import logger from '../../../core/config/logger';

// --- Config ---
const BINANCE_BASE_URL = process.env.BINANCE_BASE_URL?.trim() || 'https://api.binance.com'; // spot default
// futures için: https://fapi.binance.com

const TIMEOUT_MS = Number(process.env.BINANCE_TIMEOUT_MS || 4000);
const MAX_RETRIES = Number(process.env.BINANCE_MAX_RETRIES || 2);

// --- Zod response schema ---
const BookTickerSchema = z.object({
  symbol: z.string(),
  bidPrice: z.string(),
  askPrice: z.string(),
});

type BookTicker = z.infer<typeof BookTickerSchema>;

// --- Service ---
export class BinanceService {
  private http: AxiosInstance;

  constructor(baseURL = BINANCE_BASE_URL) {
    this.http = axios.create({
      baseURL,
      timeout: TIMEOUT_MS,
      headers: {
        'User-Agent': 'CryptoHighway-Backend/1.0',
      },
    });
  }

  /**
   * BookTicker üzerinden mid price = (bid + ask) / 2
   * Spot:  GET /api/v3/ticker/bookTicker?symbol=BTCUSDT
   * Futures: GET /fapi/v1/ticker/bookTicker?symbol=BTCUSDT  (baseURL'i fapi ver)
   */
  async getMidPrice(symbol: string): Promise<number> {
    const sym = symbol.toUpperCase();
    const path = this.isFutures() ? '/fapi/v1/ticker/bookTicker' : '/api/v3/ticker/bookTicker';

    let attempt = 0;
    while (true) {
      try {
        const { data } = await this.http.get(path, { params: { symbol: sym } });
        const parsed = BookTickerSchema.parse(data as BookTicker);

        const bid = Number(parsed.bidPrice);
        const ask = Number(parsed.askPrice);
        if (!isFinite(bid) || !isFinite(ask) || bid <= 0 || ask <= 0) {
          throw new Error(`Invalid bid/ask: bid=${parsed.bidPrice} ask=${parsed.askPrice}`);
        }

        const mid = (bid + ask) / 2;
        return mid;
      } catch (err: any) {
        attempt++;
        const code = err?.code || err?.response?.status || 'UNKNOWN';
        logger.warn('Binance getMidPrice failed', {
          symbol: sym,
          attempt,
          code,
          message: err?.message,
        });
        if (attempt > MAX_RETRIES) {
          throw new Error(
            `Failed to fetch mid price for ${sym}: ${err?.message || 'unknown error'}`,
          );
        }
        // basit geri çekilme
        await new Promise(r => setTimeout(r, 150 * attempt));
      }
    }
  }

  /**
   * Son işlem fiyatı (opsiyonel yardımcı)
   * Spot:  GET /api/v3/ticker/price?symbol=BTCUSDT
   * Futures: GET /fapi/v1/ticker/price?symbol=BTCUSDT
   */
  async getLastPrice(symbol: string): Promise<number> {
    const sym = symbol.toUpperCase();
    const path = this.isFutures() ? '/fapi/v1/ticker/price' : '/api/v3/ticker/price';

    const { data } = await this.http.get(path, { params: { symbol: sym } });
    // { symbol: 'BTCUSDT', price: '65000.00' } bekleriz
    const price = Number((data && data.price) ?? NaN);
    if (!isFinite(price) || price <= 0) {
      throw new Error(`Invalid last price for ${sym}: ${JSON.stringify(data)}`);
    }
    return price;
  }

  private isFutures() {
    // kaba ayrım: fapi ile başlıyorsa futures
    return this.http.defaults.baseURL?.includes('//fapi.') ?? false;
  }
}

// --- Factory helpers ---
export const binanceSpot = new BinanceService('https://api.binance.com');
// Futures gerekiyorsa şu şekilde kullan:
// export const binanceFutures = new BinanceService('https://fapi.binance.com');
