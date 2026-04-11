import axios from 'axios';
import logger from '../core/config/logger';
import redisClient from '../core/config/redis';

// CoinGecko IDs to track
const AIMED_TECHNOLOGIES = ['bitcoin', 'ethereum', 'binancecoin', 'solana'];
const API_URL = 'https://api.coingecko.com/api/v3/simple/price';

export const processCoinGeckoProxy = async () => {
  try {
    const ids = AIMED_TECHNOLOGIES.join(',');
    const { data } = await axios.get(API_URL, {
      params: { ids, vs_currencies: 'usd' },
      headers: { 'User-Agent': 'CryptoHighway-Server/Proxy' },
      timeout: 5000,
    });

    // data format: { "bitcoin": { "usd": 50000 }, "ethereum": { ... } }
    if (data) {
      for (const coin of AIMED_TECHNOLOGIES) {
        if (data[coin] && data[coin].usd) {
          const price = data[coin].usd;
          // Store in redis with 60 sec expiry so it cleans up if proxy fails
          await redisClient.setEx(`proxy:price:${coin}`, 60, price.toString());
        }
      }
    }
  } catch (error: any) {
    logger.warn('CoinGecko Proxy Job Failed to fetch prices', {
      message: error.message,
    });
  }
};
