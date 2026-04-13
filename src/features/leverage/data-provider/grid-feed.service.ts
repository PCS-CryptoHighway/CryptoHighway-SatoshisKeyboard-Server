import logger from '../../../core/config/logger';
import { Decimal } from '@prisma/client/runtime/library';
import redisClient from '../../../core/config/redis';

// Symbol → CoinGecko ID mapping (internal, never sent to client)
// Accepts multiple suffix formats: USD, USDT, P1X
const SYMBOL_MAP: Record<string, string> = {
  // USD pairs (primary)
  BTCUSD: 'bitcoin',
  ETHUSD: 'ethereum',
  BNBUSD: 'binancecoin',
  SOLUSD: 'solana',
  // USDT pairs (Binance format — iOS compatibility)
  BTCUSDT: 'bitcoin',
  ETHUSDT: 'ethereum',
  BNBUSDT: 'binancecoin',
  SOLUSDT: 'solana',
  // P1X pairs (legacy game-mode)
  BTCP1X: 'bitcoin',
  ETHP1X: 'ethereum',
  BNBP1X: 'binancecoin',
  SOLP1X: 'solana',
};

// Fallback prices when data provider is unreachable (internal only)
const FALLBACK_PRICES: Record<string, number> = {
  bitcoin: 50000,
  ethereum: 3000,
  binancecoin: 600,
  solana: 140,
};

// --- Service ---
export class GridFeedService {
  /**
   * Get current price from Redis Proxy Cache (Zero Latency)
   */
  async getMidPrice(symbol: string): Promise<number> {
    const sym = symbol.toUpperCase();
    const coinId = SYMBOL_MAP[sym];

    if (!coinId) {
      throw new Error(`Unknown symbol: ${sym}`);
    }

    try {
      const cached = await redisClient.get(`proxy:price:${coinId}`);
      if (cached) {
        const price = parseFloat(cached);
        if (!isNaN(price) && price > 0) return price;
      }

      // If Redis has no data yet (proxy hasn't fired or proxy crashed), use fallback
      const fallback = FALLBACK_PRICES[coinId];
      if (fallback) {
        logger.warn(`GridFeed Proxy missed. Using fallback price for ${coinId}: ${fallback}`);
        return fallback;
      }
      throw new Error(`Failed to fetch price for ${sym}: No proxy or fallback data.`);
    } catch (err: any) {
      logger.error('GridFeed error reading from proxy', { symbol: sym, error: err.message });
      throw err;
    }
  }

  /**
   * Get last price (alias for getMidPrice in CoinGecko context)
   */
  async getLastPrice(symbol: string): Promise<number> {
    return this.getMidPrice(symbol);
  }
}

// --- Factory helpers ---
export const gridFeed = new GridFeedService();

export const getCurrentPrice = async (symbol: string): Promise<Decimal> => {
  const price = await gridFeed.getMidPrice(symbol);
  return new Decimal(price);
};
