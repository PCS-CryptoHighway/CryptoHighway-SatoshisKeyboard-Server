/**
 * Bot Arbitrage Service
 *
 * Detects cross-pair pricing inconsistencies and finds profitable opportunities.
 * Used by Arbitrageur bots to balance the market.
 */

import prisma from '../../core/config/db';
import { getFairValue, findBetterDeal } from './bot.fair-values';
import { TechNetworkStatus } from '@prisma/client';

export interface ArbitrageOpportunity {
  itemName: string;
  buyWith: 'P1X' | 'GOLD';
  buyPairId: string;
  sellPairId: string | null;
  buyPrice: number;
  sellPrice: number;
  profitPercent: number;
}

export interface PairPriceInfo {
  pairId: string;
  baseItemId: string;
  baseItemName: string;
  quoteAsset: 'P1X' | 'ITEM';
  quoteItemName: string | null;
  lastPrice: number;
  bestBid: number | null;
  bestAsk: number | null;
}

/**
 * Get current prices for all active trade pairs
 */
export async function getAllPairPrices(): Promise<PairPriceInfo[]> {
  const pairs = await prisma.techNetwork.findMany({
    where: { status: TechNetworkStatus.ACTIVE },
    include: {
      baseItem: { select: { name: true } },
      quoteItem: { select: { name: true } },
    },
  });

  return pairs.map(p => ({
    pairId: p.id,
    baseItemId: p.baseItemId,
    baseItemName: p.baseItem.name,
    quoteAsset: p.quoteAsset,
    quoteItemName: p.quoteItem?.name ?? null,
    lastPrice: p.lastPrice ? Number(p.lastPrice) : 0,
    bestBid: null, // Will be populated from snapshot if needed
    bestAsk: null,
  }));
}

/**
 * Find arbitrage opportunities across pairs
 *
 * Example: If SpeedMaster/USD = $10,000 and SpeedMaster/Gold = 2 Gold,
 * and Gold/USD = $10,000, then buying with USD ($10k) is cheaper than
 * buying with Gold (2 * $10k = $20k).
 */
export async function findArbitrageOpportunities(): Promise<ArbitrageOpportunity[]> {
  const pairs = await getAllPairPrices();
  const opportunities: ArbitrageOpportunity[] = [];

  // Find Gold/USD price first (our anchor)
  const goldUsdPair = pairs.find(
    p => p.baseItemName.toLowerCase() === 'gold' && p.quoteAsset === 'P1X',
  );
  const goldUsdRate = goldUsdPair?.lastPrice ?? 10000;

  // Group pairs by base item
  const pairsByItem: Record<string, PairPriceInfo[]> = {};
  for (const pair of pairs) {
    const key = pair.baseItemName.toLowerCase();
    if (!pairsByItem[key]) pairsByItem[key] = [];
    pairsByItem[key].push(pair);
  }

  // For each item with multiple pairs, check for arbitrage
  for (const [itemName, itemPairs] of Object.entries(pairsByItem)) {
    if (itemPairs.length < 2) continue; // Need at least 2 pairs

    const usdPair = itemPairs.find(p => p.quoteAsset === 'P1X');
    const goldPair = itemPairs.find(
      p => p.quoteAsset === 'ITEM' && p.quoteItemName?.toLowerCase() === 'gold',
    );

    if (!usdPair || !goldPair) continue;

    const usdPrice = usdPair.lastPrice;
    const goldPrice = goldPair.lastPrice;

    if (usdPrice <= 0 || goldPrice <= 0) continue;

    const betterDeal = findBetterDeal(itemName, usdPrice, goldPrice, goldUsdRate);

    if (betterDeal !== 'EQUAL') {
      const goldPriceInUsd = goldPrice * goldUsdRate;
      const profitPercent =
        Math.abs(usdPrice - goldPriceInUsd) / Math.min(usdPrice, goldPriceInUsd);

      // Only report if profit > 5%
      if (profitPercent > 0.05) {
        opportunities.push({
          itemName,
          buyWith: betterDeal,
          buyPairId: betterDeal === 'P1X' ? usdPair.pairId : goldPair.pairId,
          sellPairId: betterDeal === 'P1X' ? goldPair.pairId : usdPair.pairId,
          buyPrice: betterDeal === 'P1X' ? usdPrice : goldPrice,
          sellPrice: betterDeal === 'P1X' ? goldPrice : usdPrice,
          profitPercent,
        });
      }
    }
  }

  // Sort by profit (highest first)
  return opportunities.sort((a, b) => b.profitPercent - a.profitPercent);
}

/**
 * Check if an item is overvalued or undervalued
 */
export function getItemValuation(
  itemName: string,
  currentPrice: number,
  quoteAsset: 'P1X' | 'GOLD',
): 'OVERVALUED' | 'UNDERVALUED' | 'FAIR' {
  const fair = getFairValue(itemName);
  if (!fair) return 'FAIR';

  const fairPrice = quoteAsset === 'P1X' ? fair.usdValue : fair.goldValue;
  const deviation = (currentPrice - fairPrice) / fairPrice;

  if (deviation > fair.volatility) return 'OVERVALUED';
  if (deviation < -fair.volatility) return 'UNDERVALUED';
  return 'FAIR';
}
