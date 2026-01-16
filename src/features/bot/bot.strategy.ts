import { BotStrategy } from '@prisma/client';
import { TradeDecision, BotConfig, DEFAULT_BOT_CONFIG } from './bot.types';
import { TradePairView, MarketSnapshotView } from '../marketplace/order/market.order.types';

/**
 * Trading pair with snapshot data for strategy decisions
 */
interface TradePairWithSnapshot extends TradePairView {
  snapshot?: MarketSnapshotView;
}

/**
 * Random number between min and max (inclusive)
 */
function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Random float with precision
 */
function randomFloat(min: number, max: number, decimals: number = 2): number {
  const value = Math.random() * (max - min) + min;
  return Number(value.toFixed(decimals));
}

/**
 * Random boolean with probability
 */
function randomBool(probability: number = 0.5): boolean {
  return Math.random() < probability;
}

/**
 * MARKET_MAKER Strategy
 * Places limit orders on both sides of the spread
 * Market makers CREATE liquidity - they don't need counter orders
 */
function marketMakerStrategy(
  pair: TradePairWithSnapshot,
  config: BotConfig,
  hasItems: boolean,
  hasUsd: boolean,
): TradeDecision {
  // Use lastPrice or fallback to a reasonable default for new pairs (integer)
  const lastPrice = parseFloat(pair.lastPrice ?? '0') || randomInt(10, 100);

  // Market makers can place orders as long as they have resources
  const canBuy = hasUsd;
  const canSell = hasItems;

  if (!canBuy && !canSell) {
    return { action: 'SKIP', type: 'LIMIT', quantity: 0, tradePairId: pair.id };
  }

  // Prefer the side with better opportunity, or random if both available
  const action = canBuy && (!canSell || randomBool(0.5)) ? 'BUY' : 'SELL';
  const deviation = config.priceDeviation;

  // Market makers place limit orders slightly off the market price
  const price =
    action === 'BUY'
      ? lastPrice * (1 - deviation * Math.random()) // Bid below market
      : lastPrice * (1 + deviation * Math.random()); // Ask above market

  const quantity = randomInt(config.minQuantity, config.maxQuantity);

  return {
    action,
    type: 'LIMIT',
    quantity,
    price: String(Math.max(1, Math.round(price))),
    tradePairId: pair.id,
  };
}

/**
 * RANDOM_TRADER Strategy
 * Randomly places market or limit orders to generate volume
 * MARKET orders require counter-orders, LIMIT orders create liquidity
 */
function randomTraderStrategy(
  pair: TradePairWithSnapshot,
  config: BotConfig,
  hasItems: boolean,
  hasUsd: boolean,
): TradeDecision {
  const snapshot = pair.snapshot;
  // Use lastPrice or fallback for new pairs (integer)
  const lastPrice = parseFloat(pair.lastPrice ?? '0') || randomInt(10, 100);

  // For MARKET orders, need counter-orders; for LIMIT, just need resources
  const hasCounterBuyOrders = (snapshot?.availableForBuy ?? 0) > 0;
  const hasCounterSellOrders = (snapshot?.availableForSale ?? 0) > 0;

  // Determine what actions are possible
  const canMarketBuy = hasUsd && hasCounterSellOrders;
  const canMarketSell = hasItems && hasCounterBuyOrders;
  const canLimitBuy = hasUsd;
  const canLimitSell = hasItems;

  if (!canLimitBuy && !canLimitSell) {
    return { action: 'SKIP', type: 'MARKET', quantity: 0, tradePairId: pair.id };
  }

  // Decide if we want to try a market order
  const wantsMarket = randomBool(config.marketOrderProbability);

  if (wantsMarket && (canMarketBuy || canMarketSell)) {
    // Market order path - requires counter-orders
    const action = canMarketBuy && (!canMarketSell || randomBool(0.5)) ? 'BUY' : 'SELL';
    const maxQty =
      action === 'BUY'
        ? Math.min(config.maxQuantity, snapshot?.availableForSale ?? config.maxQuantity)
        : Math.min(config.maxQuantity, snapshot?.availableForBuy ?? config.maxQuantity);
    const quantity = randomInt(config.minQuantity, Math.max(config.minQuantity, maxQty));

    return { action, type: 'MARKET', quantity, tradePairId: pair.id };
  }

  // Limit order path - creates liquidity, no counter-orders needed
  const action = canLimitBuy && (!canLimitSell || randomBool(0.5)) ? 'BUY' : 'SELL';
  const quantity = randomInt(config.minQuantity, config.maxQuantity);
  const deviation = config.priceDeviation;
  const price =
    action === 'BUY'
      ? lastPrice * (1 - deviation * Math.random())
      : lastPrice * (1 + deviation * Math.random());

  return {
    action,
    type: 'LIMIT',
    quantity,
    price: String(Math.max(1, Math.round(price))),
    tradePairId: pair.id,
  };
}

/**
 * TREND_FOLLOWER Strategy
 * Buys when price is rising, sells when falling
 * MARKET orders require counter-orders, LIMIT orders create liquidity
 */
function trendFollowerStrategy(
  pair: TradePairWithSnapshot,
  config: BotConfig,
  hasItems: boolean,
  hasUsd: boolean,
): TradeDecision {
  // Use lastPrice or fallback for new pairs (integer)
  const lastPrice = parseFloat(pair.lastPrice ?? '0') || randomInt(10, 100);
  const change24h = parseFloat(pair.priceChange24h ?? '0');
  const snapshot = pair.snapshot;

  // For MARKET orders, need counter-orders; for LIMIT, just need resources
  const hasCounterBuyOrders = (snapshot?.availableForBuy ?? 0) > 0;
  const hasCounterSellOrders = (snapshot?.availableForSale ?? 0) > 0;

  const canLimitBuy = hasUsd;
  const canLimitSell = hasItems;

  if (!canLimitBuy && !canLimitSell) {
    return { action: 'SKIP', type: 'MARKET', quantity: 0, tradePairId: pair.id };
  }

  // Follow the trend for direction decision
  let action: 'BUY' | 'SELL';
  if (change24h > 0 && canLimitBuy) {
    action = 'BUY'; // Price rising, buy
  } else if (change24h < 0 && canLimitSell) {
    action = 'SELL'; // Price falling, sell
  } else if (canLimitBuy) {
    action = 'BUY';
  } else {
    action = 'SELL';
  }

  const quantity = randomInt(config.minQuantity, config.maxQuantity);

  // Try market order if counter-orders exist
  const wantsMarket = randomBool(config.marketOrderProbability);
  const canMarket =
    (action === 'BUY' && hasCounterSellOrders) || (action === 'SELL' && hasCounterBuyOrders);

  if (wantsMarket && canMarket) {
    return { action, type: 'MARKET', quantity, tradePairId: pair.id };
  }

  // Limit order - creates liquidity
  const deviation = config.priceDeviation;
  const price =
    action === 'BUY'
      ? lastPrice * (1 - deviation * 0.5 * Math.random())
      : lastPrice * (1 + deviation * 0.5 * Math.random());

  return {
    action,
    type: 'LIMIT',
    quantity,
    price: String(Math.max(1, Math.round(price))),
    tradePairId: pair.id,
  };
}

/**
 * Make trading decision based on bot strategy
 */
export function makeTradeDecision(
  strategy: BotStrategy,
  pair: TradePairWithSnapshot,
  config: BotConfig = DEFAULT_BOT_CONFIG,
  hasItems: boolean = true,
  hasUsd: boolean = true,
): TradeDecision {
  switch (strategy) {
    case 'MARKET_MAKER':
      return marketMakerStrategy(pair, config, hasItems, hasUsd);
    case 'RANDOM_TRADER':
      return randomTraderStrategy(pair, config, hasItems, hasUsd);
    case 'TREND_FOLLOWER':
      return trendFollowerStrategy(pair, config, hasItems, hasUsd);
    default:
      return randomTraderStrategy(pair, config, hasItems, hasUsd);
  }
}

/**
 * Select a random trade pair from available pairs
 */
export function selectRandomPair(pairs: TradePairWithSnapshot[]): TradePairWithSnapshot | null {
  if (pairs.length === 0) return null;
  return pairs[randomInt(0, pairs.length - 1)];
}

/**
 * Shuffle array and select percentage of items
 */
export function shuffleAndSelect<T>(arr: T[], minPercent: number, maxPercent: number): T[] {
  const shuffled = [...arr].sort(() => Math.random() - 0.5);
  const percent = randomFloat(minPercent, maxPercent);
  const count = Math.max(1, Math.floor(shuffled.length * percent));
  return shuffled.slice(0, count);
}

/**
 * Random delay for natural trading behavior
 */
export function randomDelay(minMs: number, maxMs: number): Promise<void> {
  const delay = randomInt(minMs, maxMs);
  return new Promise(resolve => setTimeout(resolve, delay));
}
