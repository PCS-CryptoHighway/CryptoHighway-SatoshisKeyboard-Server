import WebSocket from 'ws';
import logger from '../../core/config/logger';
import redisClient from '../../core/config/redis';

const BINANCE_WS_URL = 'wss://stream.binance.com:9443/ws/btcusdt@trade/ethusdt@trade/solusdt@trade/jupusdt@trade/paxgusdt@trade';

const TICK_RETENTION = {
  '1s': 10 * 60,       // 10 dakika
  '1m': 2 * 60 * 60,   // 2 saat
  '1h': 7 * 24 * 3600, // 7 gün
};

const SYMBOL_MAP: Record<string, { coin: string; symbol: string }> = {
  BTCUSDT: { coin: 'bitcoin', symbol: 'BTC' },
  ETHUSDT: { coin: 'ethereum', symbol: 'ETH' },
  SOLUSDT: { coin: 'solana', symbol: 'SOL' },
  JUPUSDT: { coin: 'jupiter', symbol: 'JUP' },
  // Pro ETH pili [ETH · PAXG] (plan §0.3). `pax-gold` = CoinGecko kimliği;
  // grid-feed `proxy:price:pax-gold`u okur. Yedek fiyatı YOK: akış yoksa OFFLINE.
  PAXGUSDT: { coin: 'pax-gold', symbol: 'PAXG' },
};

let ws: WebSocket | null = null;
const priceBuffer = new Map<string, number>();
let flushInterval: NodeJS.Timeout | null = null;

export function startBinancePriceStream() {
  if (ws) return;
  
  logger.info('Starting Binance WebSocket stream for real-time prices...');
  ws = new WebSocket(BINANCE_WS_URL);

  ws.on('open', () => {
    logger.info('✅ Binance WebSocket connected.');
    // Flush buffer to Redis every 500ms for high-frequency updates without overloading Redis
    flushInterval = setInterval(flushPricesToRedis, 500);
  });

  ws.on('message', (data: WebSocket.RawData) => {
    try {
      const parsed = JSON.parse(data.toString());
      if (parsed.e === 'trade' && parsed.s && parsed.p) {
        const symbol = parsed.s.toUpperCase(); // e.g. BTCUSDT
        const price = parseFloat(parsed.p);
        priceBuffer.set(symbol, price);
      }
    } catch (err) {
      logger.error('Error parsing Binance message', { error: String(err) });
    }
  });

  ws.on('close', () => {
    logger.warn('Binance WebSocket closed. Reconnecting in 5s...');
    cleanup();
    setTimeout(startBinancePriceStream, 5000);
  });

  ws.on('error', (err) => {
    logger.error('Binance WebSocket error', { error: String(err) });
    ws?.close();
  });
}

function cleanup() {
  if (flushInterval) clearInterval(flushInterval);
  flushInterval = null;
  ws = null;
}

/**
 * Redis Pub/Sub channel — `market:price_update`. Her flush'ta o ankı taze
 * fiyatları yayınlar; `wssOnline.ts` subscriber'ı dinler ve tüm bağlı
 * client'lara fanout eder. iOS RealTimeService.swift line 755-760 zaten
 * `market:price_update` topic'i parse etmek üzere abone.
 *
 * Eski `startMarketPricePush()` 5sn snapshot broadcast yerine, her flush'ta
 * (500ms cadence + sadece yeni trade geldiyse) saliesine push.
 */
const MARKET_PRICE_UPDATE_CHANNEL = 'market:price_update';

async function flushPricesToRedis() {
  if (priceBuffer.size === 0) return;

  // Capture flush snapshot — buffer.clear() öncesinde fanout için saklanır.
  const snapshot: Record<string, number> = {};

  try {
    const now = Date.now();
    const currentMinuteSlot = Math.floor(now / 60_000);
    const currentHourSlot = Math.floor(now / 3_600_000);

    // 2026-05-03 — Live last-point update (canlı son nokta + boundary'de yeni).
    // 500ms flush cadence ile her cycle'da 1m & 1h key'lerinin son tick
    // slot'una bakılır:
    //   • Aynı dakika/saat slot ise → son tick'i zRem + zAdd (replace, fiyat
    //     değişimi son nokta'da görünür → chart canlı hareket eder)
    //   • Yeni dakika/saat slot ise → yeni tick append (yeni nokta açılır)
    // Pre-pipeline read: aktif buffer'daki coin'lerin son 1m/1h tick'leri.
    const lastTicksBySymbol: Record<string, { last1m?: string; last1h?: string }> = {};
    for (const [binanceSymbol] of priceBuffer.entries()) {
      const mapping = SYMBOL_MAP[binanceSymbol];
      if (!mapping) continue;
      const { symbol } = mapping;
      const [last1m] = await redisClient.zRange(`market:ticks:${symbol}:1m`, -1, -1);
      const [last1h] = await redisClient.zRange(`market:ticks:${symbol}:1h`, -1, -1);
      lastTicksBySymbol[symbol] = { last1m, last1h };
    }

    const pipeline = redisClient.multi();

    for (const [binanceSymbol, price] of priceBuffer.entries()) {
      const mapping = SYMBOL_MAP[binanceSymbol];
      if (!mapping) continue;

      const { coin, symbol } = mapping;
      const tickValue = `${now}:${price}`;

      // Snapshot: iOS payload format (`{ BTC: 78500.5, ETH: 3200.1, SOL: 190.2 }`).
      snapshot[symbol] = price;

      // 1. Update proxy current price (Zero Latency Grid Feed will read this)
      pipeline.setEx(`proxy:price:${coin}`, 60, price.toString());

      // 2. Tick history — sorted set (score = timestamp ms, value = "timestamp:price")
      // 1s: her flush (500ms) — son 10 dakika, raw stream
      pipeline.zAdd(`market:ticks:${symbol}:1s`, { score: now, value: tickValue });
      pipeline.zRemRangeByScore(`market:ticks:${symbol}:1s`, 0, now - TICK_RETENTION['1s'] * 1000);

      // 1m: aynı dakika ise son tick'i replace, yeni dakika ise append
      const last1m = lastTicksBySymbol[symbol]?.last1m;
      const last1mSlot = last1m ? Math.floor(parseInt(last1m.split(':')[0]) / 60_000) : -1;
      if (last1mSlot === currentMinuteSlot && last1m) {
        pipeline.zRem(`market:ticks:${symbol}:1m`, last1m);
      }
      pipeline.zAdd(`market:ticks:${symbol}:1m`, { score: now, value: tickValue });
      pipeline.zRemRangeByScore(`market:ticks:${symbol}:1m`, 0, now - TICK_RETENTION['1m'] * 1000);

      // 1h: aynı saat ise replace, yeni saat ise append
      const last1h = lastTicksBySymbol[symbol]?.last1h;
      const last1hSlot = last1h ? Math.floor(parseInt(last1h.split(':')[0]) / 3_600_000) : -1;
      if (last1hSlot === currentHourSlot && last1h) {
        pipeline.zRem(`market:ticks:${symbol}:1h`, last1h);
      }
      pipeline.zAdd(`market:ticks:${symbol}:1h`, { score: now, value: tickValue });
      pipeline.zRemRangeByScore(`market:ticks:${symbol}:1h`, 0, now - TICK_RETENTION['1h'] * 1000);
    }

    await pipeline.exec();
    // Clear buffer after successful flush
    priceBuffer.clear();

    // Saliesine fanout — Redis Pub/Sub kanalına publish et. wssOnline.ts
    // subscriber'ı dinler ve tüm client'lara WS frame olarak iletir.
    if (Object.keys(snapshot).length > 0) {
      const event = JSON.stringify({
        version: 'v1',
        type: 'MARKET_PRICE_UPDATE',
        payload: { prices: snapshot },
        meta: { ts: new Date(now).toISOString(), source: 'binance-stream' },
      });
      await redisClient.publish(MARKET_PRICE_UPDATE_CHANNEL, event);
    }
  } catch (err) {
    logger.error('Failed to flush Binance prices to Redis', { error: String(err) });
  }
}
