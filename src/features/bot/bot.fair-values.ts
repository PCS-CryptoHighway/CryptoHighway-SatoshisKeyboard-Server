/**
 * Fair Value Configuration for Bot Trading
 *
 * These values serve as REFERENCE prices for bootstrap liquidity.
 *
 * Gold/USD: $7,500 - $15,000 (avg $10,000)
 * Items: 10 - 100 Gold each
 *
 * Once real users come (2-3x bot volume), bots will be disabled.
 */

export interface ItemFairValue {
  name: string;
  goldValue: number; // How many Gold this item is worth
  usdValue: number; // goldValue * GOLD_USD_PRICE
  volatility: number; // How much it can deviate (0.2 = 20%)
}

// Base Gold price in USD
export const GOLD_USD_BASE = 10000;

/**
 * Fair value table for all tradeable items
 * Items are priced in Gold (10-100 range)
 */
export const FAIR_VALUES: Record<string, ItemFairValue> = {
  // Currency base
  gold: {
    name: 'gold',
    goldValue: 1,
    usdValue: GOLD_USD_BASE,
    volatility: 0.25, // Can swing 25% ($7,500 - $12,500)
  },

  // Rare Items (50-100 Gold)
  speedmaster: {
    name: 'speedmaster',
    goldValue: 80, // 80 Gold
    usdValue: 80 * GOLD_USD_BASE, // $800,000
    volatility: 0.2,
  },

  // Mid-tier Items (20-50 Gold)
  firemaster: {
    name: 'firemaster',
    goldValue: 35, // 35 Gold
    usdValue: 35 * GOLD_USD_BASE, // $350,000
    volatility: 0.25,
  },

  onegetsu: {
    name: 'onegetsu',
    goldValue: 25, // 25 Gold
    usdValue: 25 * GOLD_USD_BASE, // $250,000
    volatility: 0.25,
  },

  // Common Items (10-20 Gold)
  fire: {
    name: 'fire',
    goldValue: 12, // 12 Gold
    usdValue: 12 * GOLD_USD_BASE, // $120,000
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
  quoteAsset: 'P1X' | 'GOLD',
): boolean {
  const fair = getFairValue(itemName);
  if (!fair) return true; // Unknown item, assume fair

  const fairPrice = quoteAsset === 'P1X' ? fair.usdValue : fair.goldValue;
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
  quoteAsset: 'P1X' | 'GOLD',
): number {
  const fair = getFairValue(itemName);
  if (!fair) return 0;

  const fairPrice = quoteAsset === 'P1X' ? fair.usdValue : fair.goldValue;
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
): 'P1X' | 'GOLD' | 'EQUAL' {
  // Convert gold price to USD equivalent
  const goldPriceInUsd = goldPrice * goldUsdRate;

  // 5% threshold for meaningful difference
  const threshold = 0.05;

  if (usdPrice < goldPriceInUsd * (1 - threshold)) {
    return 'P1X'; // USD is cheaper
  }
  if (goldPriceInUsd < usdPrice * (1 - threshold)) {
    return 'GOLD'; // Gold is cheaper
  }
  return 'EQUAL';
}
