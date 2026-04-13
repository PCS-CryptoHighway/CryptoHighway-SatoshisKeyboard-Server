import axios from 'axios';
import redisClient from '../../core/config/redis';
import logger from '../../core/config/logger';

const COINGECKO_BASE = 'https://api.coingecko.com/api/v3';
const CACHE_TTL = 30; // 30 saniye cache

// Symbol → CoinGecko ID mapping
const SYMBOL_TO_COINGECKO: Record<string, string> = {
  BTC: 'bitcoin',
  ETH: 'ethereum',
  BNB: 'binancecoin',
  SOL: 'solana',
};

const COINGECKO_TO_SYMBOL: Record<string, string> = {
  bitcoin: 'BTC',
  ethereum: 'ETH',
  binancecoin: 'BNB',
  solana: 'SOL',
};

/**
 * Tüm coinlerin anlık fiyatları — Redis cache'ten
 */
export async function getPrices(): Promise<Record<string, number>> {
  const prices: Record<string, number> = {};

  for (const [symbol, coinId] of Object.entries(SYMBOL_TO_COINGECKO)) {
    const cached = await redisClient.get(`proxy:price:${coinId}`);
    if (cached) {
      prices[symbol] = parseFloat(cached);
    }
  }

  return prices;
}

/**
 * Fiyat grafiği — CoinGecko market_chart proxy
 * days: 1, 7, 30, 90, 365
 */
export async function getChart(symbol: string, days: number = 1): Promise<number[][]> {
  const coinId = SYMBOL_TO_COINGECKO[symbol.toUpperCase()];
  if (!coinId) return [];

  const cacheKey = `market:chart:${coinId}:${days}`;
  const cached = await redisClient.get(cacheKey);
  if (cached) return JSON.parse(cached);

  try {
    const { data } = await axios.get(`${COINGECKO_BASE}/coins/${coinId}/market_chart`, {
      params: { vs_currency: 'usd', days },
      headers: { 'User-Agent': 'CryptoHighway-Server/Proxy' },
      timeout: 10000,
    });

    // data.prices = [[timestamp, price], [timestamp, price], ...]
    const prices = data.prices || [];
    await redisClient.setEx(cacheKey, days <= 1 ? 60 : 300, JSON.stringify(prices));
    return prices;
  } catch (err: any) {
    logger.warn('Market chart fetch failed', { symbol, days, error: err.message });
    return [];
  }
}

/**
 * 24h ticker stats — CoinGecko markets proxy
 */
export async function getTickers(): Promise<any[]> {
  const cacheKey = 'market:tickers';
  const cached = await redisClient.get(cacheKey);
  if (cached) return JSON.parse(cached);

  try {
    const ids = Object.values(SYMBOL_TO_COINGECKO).join(',');
    const { data } = await axios.get(`${COINGECKO_BASE}/coins/markets`, {
      params: {
        vs_currency: 'usd',
        ids,
        order: 'market_cap_desc',
        sparkline: false,
        price_change_percentage: '1h,24h,7d',
      },
      headers: { 'User-Agent': 'CryptoHighway-Server/Proxy' },
      timeout: 10000,
    });

    const tickers = (data || []).map((coin: any) => ({
      symbol: COINGECKO_TO_SYMBOL[coin.id] || coin.symbol.toUpperCase(),
      name: coin.name,
      image: coin.image,
      currentPrice: coin.current_price,
      high24h: coin.high_24h,
      low24h: coin.low_24h,
      priceChange24h: coin.price_change_24h,
      priceChangePercentage24h: coin.price_change_percentage_24h,
      priceChangePercentage1h: coin.price_change_percentage_1h_in_currency,
      priceChangePercentage7d: coin.price_change_percentage_7d_in_currency,
      totalVolume: coin.total_volume,
      marketCap: coin.market_cap,
    }));

    await redisClient.setEx(cacheKey, CACHE_TTL, JSON.stringify(tickers));
    return tickers;
  } catch (err: any) {
    logger.warn('Market tickers fetch failed', { error: err.message });
    return [];
  }
}

/**
 * Coin bilgisi — açıklama, link'ler
 */
export async function getCoinInfo(symbol: string): Promise<any | null> {
  const coinId = SYMBOL_TO_COINGECKO[symbol.toUpperCase()];
  if (!coinId) return null;

  const cacheKey = `market:info:${coinId}`;
  const cached = await redisClient.get(cacheKey);
  if (cached) return JSON.parse(cached);

  try {
    const { data } = await axios.get(`${COINGECKO_BASE}/coins/${coinId}`, {
      params: {
        localization: false,
        tickers: false,
        market_data: false,
        community_data: false,
        developer_data: false,
      },
      headers: { 'User-Agent': 'CryptoHighway-Server/Proxy' },
      timeout: 10000,
    });

    const info = {
      symbol: symbol.toUpperCase(),
      name: data.name,
      description: data.description?.en || '',
      image: data.image?.large || '',
      links: {
        homepage: data.links?.homepage?.[0] || '',
        twitter: data.links?.twitter_screen_name || '',
        reddit: data.links?.subreddit_url || '',
      },
    };

    await redisClient.setEx(cacheKey, 3600, JSON.stringify(info)); // 1 saat cache
    return info;
  } catch (err: any) {
    logger.warn('Coin info fetch failed', { symbol, error: err.message });
    return null;
  }
}
