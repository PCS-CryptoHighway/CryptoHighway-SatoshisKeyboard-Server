/**
 * Fair Value Configuration for Bot Trading
 *
 * These values serve as REFERENCE prices, not fixed prices.
 * Bots use these to:
 * 1. Detect arbitrage opportunities (cross-pair inconsistencies)
 * 2. Determine if current market price is "fair"
 * 3. Decide whether to buy (undervalued) or sell (overvalued)
 *
 * Values should be updated periodically based on market conditions.
 */

export interface ItemFairValue {
  /** Item name (lowercase, matches DB name) */
  name: string;
  /** Fair value in USD */
  usdValue: number;
  /** Fair value in Gold (how many Gold is this item worth) */
  goldValue: number;
  /** Volatility tolerance (0.1 = 10% deviation is acceptable) */
  volatility: number;
}

/**
 * Fair value table for all tradeable items
 *
 * Gold is the anchor: 1 Gold = 10,000 USD
 * Other items are valued relative to Gold
 */
export const FAIR_VALUES: Record<string, ItemFairValue> = {
  // Currency
  gold: {
    name: 'gold',
    usdValue: 10000,
    goldValue: 1,
    volatility: 0.15, // 15% swing allowed
  },

  // Rare Items
  speedmaster: {
    name: 'speedmaster',
    usdValue: 12500, // ~1.25 Gold
    goldValue: 1.25,
    volatility: 0.25,
  },

  firemaster: {
    name: 'firemaster',
    usdValue: 2300, // ~0.23 Gold
    goldValue: 0.23,
    volatility: 0.25,
  },

  // Common Items
  fire: {
    name: 'fire',
    usdValue: 115, // ~0.0115 Gold
    goldValue: 0.0115,
    volatility: 0.3,
  },

  onegetsu: {
    name: 'onegetsu',
    usdValue: 160, // ~0.016 Gold
    goldValue: 0.016,
    volatility: 0.3,
  },
};

/**
 * Get fair value for an item by name (case-insensitive)
 */
export function getFairValue(itemName: string): ItemFairValue | null {
  const key = itemName.toLowerCase().replace(/\s+/g, '');
  return FAIR_VALUES[key] ?? null;
}

/**
 * Check if current price is within acceptable range of fair value
 */
export function isPriceFair(
  itemName: string,
  currentPrice: number,
  quoteAsset: 'USD' | 'GOLD',
): boolean {
  const fair = getFairValue(itemName);
  if (!fair) return true; // Unknown item, assume fair

  const fairPrice = quoteAsset === 'USD' ? fair.usdValue : fair.goldValue;
  const minPrice = fairPrice * (1 - fair.volatility);
  const maxPrice = fairPrice * (1 + fair.volatility);

  return currentPrice >= minPrice && currentPrice <= maxPrice;
}

/**
 * Get price deviation from fair value
 * Returns: negative = undervalued, positive = overvalued
 */
export function getPriceDeviation(
  itemName: string,
  currentPrice: number,
  quoteAsset: 'USD' | 'GOLD',
): number {
  const fair = getFairValue(itemName);
  if (!fair) return 0;

  const fairPrice = quoteAsset === 'USD' ? fair.usdValue : fair.goldValue;
  return (currentPrice - fairPrice) / fairPrice;
}

/**
 * Find the better deal between USD and Gold pairs
 * Returns which quote asset offers better value
 */
export function findBetterDeal(
  itemName: string,
  usdPrice: number,
  goldPrice: number,
  goldUsdRate: number,
): 'USD' | 'GOLD' | 'EQUAL' {
  // Convert gold price to USD equivalent
  const goldPriceInUsd = goldPrice * goldUsdRate;

  // 5% threshold for meaningful difference
  const threshold = 0.05;

  if (usdPrice < goldPriceInUsd * (1 - threshold)) {
    return 'USD'; // USD is cheaper
  }
  if (goldPriceInUsd < usdPrice * (1 - threshold)) {
    return 'GOLD'; // Gold is cheaper
  }
  return 'EQUAL';
}
