import WebSocket from 'ws';
import logger from '../../core/config/logger';
import redisClient from '../../core/config/redis';

const BINANCE_WS_URL = 'wss://stream.binance.com:9443/ws/btcusdt@trade/ethusdt@trade/solusdt@trade';

const TICK_RETENTION = {
  '1s': 10 * 60,       // 10 dakika
  '1m': 2 * 60 * 60,   // 2 saat
  '1h': 7 * 24 * 3600, // 7 gün
};

const SYMBOL_MAP: Record<string, { coin: string; symbol: string }> = {
  BTCUSDT: { coin: 'bitcoin', symbol: 'BTC' },
  ETHUSDT: { coin: 'ethereum', symbol: 'ETH' },
  SOLUSDT: { coin: 'solana', symbol: 'SOL' },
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
    const pipeline = redisClient.multi();
    const now = Date.now();

    // 2026-05-03 — Resolution boundary check (binance flush 500ms cadence).
    // 1s key her flush'ta yazılır (high-frequency); 1m sadece dakika
    // boundary'sinde, 1h sadece saat boundary'sinde — gerçek resolution
    // farkı sağlanır (1s saniyelik granularity, 1m dakikalık, 1h saatlik).
    const FLUSH_INTERVAL_MS = 500;
    const isMinuteBoundary =
      Math.floor(now / 60_000) !== Math.floor((now - FLUSH_INTERVAL_MS) / 60_000);
    const isHourBoundary =
      Math.floor(now / 3_600_000) !== Math.floor((now - FLUSH_INTERVAL_MS) / 3_600_000);

    for (const [binanceSymbol, price] of priceBuffer.entries()) {
      const mapping = SYMBOL_MAP[binanceSymbol];
      if (!mapping) continue;

      const { coin, symbol } = mapping;
      const tickValue = `${now}:${price}`;

      // Snapshot: iOS payload format (`{ BTC: 78500.5, ETH: 3200.1, SOL: 190.2 }`).
      snapshot[symbol] = price;

      // 1. Update proxy current price (Zero Latency Grid Feed will read this)
      pipeline.setEx(`proxy:price:${coin}`, 60, price.toString());

      // 2. Update ticks (For charts/history)
      // 1s: her flush — son 10 dakika
      pipeline.zAdd(`market:ticks:${symbol}:1s`, { score: now, value: tickValue });
      pipeline.zRemRangeByScore(`market:ticks:${symbol}:1s`, 0, now - TICK_RETENTION['1s'] * 1000);

      // 1m: sadece dakika boundary — son 2 saat
      if (isMinuteBoundary) {
        pipeline.zAdd(`market:ticks:${symbol}:1m`, { score: now, value: tickValue });
        pipeline.zRemRangeByScore(`market:ticks:${symbol}:1m`, 0, now - TICK_RETENTION['1m'] * 1000);
      }

      // 1h: sadece saat boundary — son 7 gün
      if (isHourBoundary) {
        pipeline.zAdd(`market:ticks:${symbol}:1h`, { score: now, value: tickValue });
        pipeline.zRemRangeByScore(`market:ticks:${symbol}:1h`, 0, now - TICK_RETENTION['1h'] * 1000);
      }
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
