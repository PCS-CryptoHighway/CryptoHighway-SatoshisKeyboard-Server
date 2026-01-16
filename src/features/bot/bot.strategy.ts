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
 */
function marketMakerStrategy(
  pair: TradePairWithSnapshot,
  config: BotConfig,
  hasItems: boolean,
  hasUsd: boolean,
): TradeDecision {
  const snapshot = pair.snapshot;
  const lastPrice = parseFloat(pair.lastPrice ?? '0');

  if (lastPrice <= 0) {
    return { action: 'SKIP', type: 'LIMIT', quantity: 0, tradePairId: pair.id };
  }

  // Decide buy or sell based on available resources
  const canBuy = hasUsd && (snapshot?.availableForSale ?? 0) > 0;
  const canSell = hasItems && (snapshot?.availableForBuy ?? 0) > 0;

  if (!canBuy && !canSell) {
    return { action: 'SKIP', type: 'LIMIT', quantity: 0, tradePairId: pair.id };
  }

  // Prefer the side with better opportunity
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
    price: price.toFixed(2),
    tradePairId: pair.id,
  };
}

/**
 * RANDOM_TRADER Strategy
 * Randomly places market or limit orders to generate volume
 */
function randomTraderStrategy(
  pair: TradePairWithSnapshot,
  config: BotConfig,
  hasItems: boolean,
  hasUsd: boolean,
): TradeDecision {
  const snapshot = pair.snapshot;
  const lastPrice = parseFloat(pair.lastPrice ?? '0');

  // Decide action based on what's possible
  const canBuy = hasUsd && (snapshot?.availableForSale ?? 0) > 0;
  const canSell = hasItems && (snapshot?.availableForBuy ?? 0) > 0;

  if (!canBuy && !canSell) {
    return { action: 'SKIP', type: 'MARKET', quantity: 0, tradePairId: pair.id };
  }

  // Random choice
  const action = canBuy && (!canSell || randomBool(0.5)) ? 'BUY' : 'SELL';
  const isMarket = randomBool(config.marketOrderProbability);

  // For market orders, use available quantity
  const maxQty =
    action === 'BUY'
      ? Math.min(config.maxQuantity, snapshot?.availableForSale ?? config.maxQuantity)
      : Math.min(config.maxQuantity, snapshot?.availableForBuy ?? config.maxQuantity);

  const quantity = randomInt(config.minQuantity, Math.max(config.minQuantity, maxQty));

  if (isMarket) {
    return {
      action,
      type: 'MARKET',
      quantity,
      tradePairId: pair.id,
    };
  }

  // Limit order with slight price variation
  const deviation = config.priceDeviation;
  const price =
    action === 'BUY'
      ? lastPrice * (1 - deviation * Math.random())
      : lastPrice * (1 + deviation * Math.random());

  return {
    action,
    type: 'LIMIT',
    quantity,
    price: price.toFixed(2),
    tradePairId: pair.id,
  };
}

/**
 * TREND_FOLLOWER Strategy
 * Buys when price is rising, sells when falling
 */
function trendFollowerStrategy(
  pair: TradePairWithSnapshot,
  config: BotConfig,
  hasItems: boolean,
  hasUsd: boolean,
): TradeDecision {
  const lastPrice = parseFloat(pair.lastPrice ?? '0');
  const change24h = parseFloat(pair.priceChange24h ?? '0');
  const snapshot = pair.snapshot;

  const canBuy = hasUsd && (snapshot?.availableForSale ?? 0) > 0;
  const canSell = hasItems && (snapshot?.availableForBuy ?? 0) > 0;

  if (!canBuy && !canSell) {
    return { action: 'SKIP', type: 'MARKET', quantity: 0, tradePairId: pair.id };
  }

  // Follow the trend
  let action: 'BUY' | 'SELL' | 'SKIP';
  if (change24h > 0 && canBuy) {
    action = 'BUY'; // Price rising, buy
  } else if (change24h < 0 && canSell) {
    action = 'SELL'; // Price falling, sell
  } else if (canBuy) {
    action = 'BUY';
  } else if (canSell) {
    action = 'SELL';
  } else {
    action = 'SKIP';
  }

  if (action === 'SKIP') {
    return { action: 'SKIP', type: 'MARKET', quantity: 0, tradePairId: pair.id };
  }

  const isMarket = randomBool(config.marketOrderProbability);
  const quantity = randomInt(config.minQuantity, config.maxQuantity);

  if (isMarket) {
    return { action, type: 'MARKET', quantity, tradePairId: pair.id };
  }

  const deviation = config.priceDeviation;
  const price =
    action === 'BUY'
      ? lastPrice * (1 - deviation * 0.5 * Math.random())
      : lastPrice * (1 + deviation * 0.5 * Math.random());

  return {
    action,
    type: 'LIMIT',
    quantity,
    price: price.toFixed(2),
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
