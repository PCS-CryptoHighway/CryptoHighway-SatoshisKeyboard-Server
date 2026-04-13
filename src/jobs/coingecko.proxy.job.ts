import axios from 'axios';
import logger from '../core/config/logger';
import redisClient from '../core/config/redis';

// CoinGecko IDs to track
const AIMED_TECHNOLOGIES = ['bitcoin', 'ethereum', 'binancecoin', 'solana'];
const COINGECKO_TO_SYMBOL: Record<string, string> = {
  bitcoin: 'BTC', ethereum: 'ETH', binancecoin: 'BNB', solana: 'SOL',
};
const API_URL = 'https://api.coingecko.com/api/v3/simple/price';

// Tick retention süreleri (saniye)
const TICK_RETENTION = {
  '1s': 10 * 60,       // 10 dakika (30s aralık × 20 tick = 10 dk)
  '1m': 2 * 60 * 60,   // 2 saat
  '1h': 7 * 24 * 3600,  // 7 gün
};

export const processCoinGeckoProxy = async () => {
  try {
    const ids = AIMED_TECHNOLOGIES.join(',');
    const { data } = await axios.get(API_URL, {
      params: { ids, vs_currencies: 'usd' },
      headers: { 'User-Agent': 'CryptoHighway-Server/Proxy' },
      timeout: 5000,
    });

    if (!data) return;

    const now = Date.now();
    const pipeline = redisClient.multi();

    for (const coin of AIMED_TECHNOLOGIES) {
      if (!data[coin]?.usd) continue;
      const price = data[coin].usd;
      const symbol = COINGECKO_TO_SYMBOL[coin];

      // Anlık fiyat cache
      pipeline.setEx(`proxy:price:${coin}`, 60, price.toString());

      // Tick history — sorted set (score = timestamp ms, value = "timestamp:price")
      const tickValue = `${now}:${price}`;

      // 1s resolution (her 30s'de bir tick)
      pipeline.zAdd(`market:ticks:${symbol}:1s`, { score: now, value: tickValue });
      pipeline.zRemRangeByScore(`market:ticks:${symbol}:1s`, 0, now - TICK_RETENTION['1s'] * 1000);

      // 1m resolution (her 30s'de bir tick, 2 saat tutulur)
      pipeline.zAdd(`market:ticks:${symbol}:1m`, { score: now, value: tickValue });
      pipeline.zRemRangeByScore(`market:ticks:${symbol}:1m`, 0, now - TICK_RETENTION['1m'] * 1000);

      // 1h resolution (her 30s'de bir tick, 7 gün tutulur)
      pipeline.zAdd(`market:ticks:${symbol}:1h`, { score: now, value: tickValue });
      pipeline.zRemRangeByScore(`market:ticks:${symbol}:1h`, 0, now - TICK_RETENTION['1h'] * 1000);
    }

    await pipeline.exec();
  } catch (error: any) {
    logger.warn('CoinGecko Proxy Job Failed to fetch prices', {
      message: error.message,
    });
  }
};
