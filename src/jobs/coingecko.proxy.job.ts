import axios from 'axios';
import logger from '../core/config/logger';
import redisClient from '../core/config/redis';

// CoinGecko IDs to track
const AIMED_TECHNOLOGIES = ['bitcoin', 'ethereum', 'solana'];
const COINGECKO_TO_SYMBOL: Record<string, string> = {
  bitcoin: 'BTC', ethereum: 'ETH', solana: 'SOL',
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

    // 2026-05-03 — Resolution boundary check.
    // Eski: cron her 30s'de 3 key'e (1s/1m/1h) AYNI tick'i yazıyordu, sadece
    // retention farklıydı → 1s ve 1m kullanıcıya aynı görünüyordu.
    // Yeni: 1m sadece dakika başında, 1h sadece saat başında yazılır →
    // gerçek resolution farkı (1s=her 30s, 1m=her dakika, 1h=her saat).
    const PREV_RUN_INTERVAL_MS = 30 * 1000;
    const minuteSlotNow = Math.floor(now / 60_000);
    const minuteSlotPrev = Math.floor((now - PREV_RUN_INTERVAL_MS) / 60_000);
    const hourSlotNow = Math.floor(now / 3_600_000);
    const hourSlotPrev = Math.floor((now - PREV_RUN_INTERVAL_MS) / 3_600_000);
    const isMinuteBoundary = minuteSlotNow !== minuteSlotPrev;
    const isHourBoundary = hourSlotNow !== hourSlotPrev;

    for (const coin of AIMED_TECHNOLOGIES) {
      if (!data[coin]?.usd) continue;
      const price = data[coin].usd;
      const symbol = COINGECKO_TO_SYMBOL[coin];

      // Anlık fiyat cache
      pipeline.setEx(`proxy:price:${coin}`, 60, price.toString());

      // Tick history — sorted set (score = timestamp ms, value = "timestamp:price")
      const tickValue = `${now}:${price}`;

      // 1s resolution: her cron run (30s) — son 10 dakika
      pipeline.zAdd(`market:ticks:${symbol}:1s`, { score: now, value: tickValue });
      pipeline.zRemRangeByScore(`market:ticks:${symbol}:1s`, 0, now - TICK_RETENTION['1s'] * 1000);

      // 1m resolution: sadece dakika boundary (her dakika 1 tick) — son 2 saat
      if (isMinuteBoundary) {
        pipeline.zAdd(`market:ticks:${symbol}:1m`, { score: now, value: tickValue });
        pipeline.zRemRangeByScore(`market:ticks:${symbol}:1m`, 0, now - TICK_RETENTION['1m'] * 1000);
      }

      // 1h resolution: sadece saat boundary (her saat 1 tick) — son 7 gün
      if (isHourBoundary) {
        pipeline.zAdd(`market:ticks:${symbol}:1h`, { score: now, value: tickValue });
        pipeline.zRemRangeByScore(`market:ticks:${symbol}:1h`, 0, now - TICK_RETENTION['1h'] * 1000);
      }
    }

    await pipeline.exec();
  } catch (error: any) {
    logger.warn('CoinGecko Proxy Job Failed to fetch prices', {
      message: error.message,
    });
  }
};
