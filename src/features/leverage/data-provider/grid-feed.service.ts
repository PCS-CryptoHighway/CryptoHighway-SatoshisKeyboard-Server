import logger from '../../../core/config/logger';
import { Decimal } from '@prisma/client/runtime/library';
import redisClient from '../../../core/config/redis';

// Symbol → CoinGecko ID mapping (internal, never sent to client)
// Accepts multiple suffix formats: USD, USDT, P1X
const SYMBOL_MAP: Record<string, string> = {
  // USD pairs (primary)
  BTCUSD: 'bitcoin',
  ETHUSD: 'ethereum',
  SOLUSD: 'solana',
  // USDT pairs (iOS compatibility)
  BTCUSDT: 'bitcoin',
  ETHUSDT: 'ethereum',
  SOLUSDT: 'solana',
  // P1X pairs (legacy game-mode)
  BTCP1X: 'bitcoin',
  ETHP1X: 'ethereum',
  SOLP1X: 'solana',
  // PAXG — Pro ETH pili [ETH · PAXG] (plan §0.3; `coin-kapsami.PRO_COINLER`).
  // Yalnız eklendi (add-only). FALLBACK_PRICES'ta KARŞILIĞI YOK: akış yoksa
  // künye OFFLINE, uydurma fiyat yok.
  PAXGUSD: 'pax-gold',
  PAXGUSDT: 'pax-gold',
  PAXGP1X: 'pax-gold',
};

// Fallback prices when data provider is unreachable (internal only)
const FALLBACK_PRICES: Record<string, number> = {
  bitcoin: 50000,
  ethereum: 3000,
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

/* ══════════════════════════════════════════════════════════════════════════ *
 * KÜNYELİ FİYAT — "bu sayı gerçek mi, yoksa yer tutucu mu?"
 *
 * `getMidPrice` Redis boşsa `FALLBACK_PRICES` döner (BTC = 50.000). O sayı bir
 * FİYAT DEĞİL, bir yer tutucudur; ama çağıranların hiçbiri ayırt edemiyordu ve
 * onunla PARA HAREKETİ yapılıyordu:
 *   • `activeMission.worker` uydurma fiyattan LİKİDE EDİYORDU,
 *   • `harvestOpenProfits` uydurma fiyattan KÂR ÖDÜYORDU (ATTACK pozisyonunda
 *     50.000 devasa sahte kâr üretir ve harvest deliği yüzünden geri alınmaz),
 *   • `getActiveMissionsWithPnl` ekrana uydurma uPNL basıyordu.
 * `liquidation-price-source.ts` bu durumu zaten "karar için ölümcül" diye
 * yazıya geçirmişti.
 *
 * ADDITIVE: `getMidPrice` / `getCurrentPrice` DEĞİŞMEDİ (dokunmak, fiyat
 * okuyan her yolu tek seferde değiştirmek olurdu). Para hareketi yapan
 * çağıranlar bu fonksiyona geçer ve `source === 'FALLBACK'` gördüğünde
 * İŞLEM YAPMAZ.
 *
 * Sözlük çakışması notu: `liquidation-price-source.ts` içindeki
 * `PriceSource = 'LIVE_STREAM' | 'PROXY_CACHE'` KAYNAK KANALINI adlandırır;
 * buradaki `'PROXY' | 'FALLBACK'` ise GERÇEKLİK künyesidir ("ölçüldü" vs
 * "yer tutucu"). İki ayrı soru, iki ayrı alan — `side` sözlüğünün bedelini bir
 * kez ödedik, aynı tuzağa isim benzerliğiyle düşülmesin diye yazılıdır.
 * ══════════════════════════════════════════════════════════════════════════ */
export type QuotedPriceSource = 'PROXY' | 'FALLBACK' | 'OFFLINE';

/**
 * `OFFLINE` (2026-09-28, M1-E E-S): canlı fiyat YOK ve bu coinin yer tutucusu
 * da YOK (PAXG). Fiyat alanı `null` — tip, her çağıranı künyeye bakmaya
 * ZORLAR: `price`ı kullanmak için önce `source === 'PROXY'` daraltması gerekir.
 * Eskiden bu durum düz `Error` fırlatıyordu → para yolunda 500, işçide her
 * turda `error` log'u. Artık FALLBACK ile aynı "işlem yok" davranışı, ayrı ad.
 */
export type QuotedPrice =
  | { price: Decimal; source: 'PROXY' | 'FALLBACK' }
  | { price: null; source: 'OFFLINE' };

export const getQuotedPrice = async (symbol: string): Promise<QuotedPrice> => {
  const sym = symbol.toUpperCase();
  const coinId = SYMBOL_MAP[sym];
  if (!coinId) throw new Error(`Unknown symbol: ${sym}`);

  const cached = await redisClient.get(`proxy:price:${coinId}`);
  if (cached) {
    const parsed = parseFloat(cached);
    if (!isNaN(parsed) && parsed > 0) {
      return { price: new Decimal(parsed), source: 'PROXY' };
    }
  }

  const fallback = FALLBACK_PRICES[coinId];
  if (fallback) return { price: new Decimal(fallback), source: 'FALLBACK' };

  return { price: null, source: 'OFFLINE' };
};
