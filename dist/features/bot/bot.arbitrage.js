"use strict";
/**
 * Bot Arbitrage Service
 *
 * Detects cross-pair pricing inconsistencies and finds profitable opportunities.
 * Used by Arbitrageur bots to balance the market.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAllPairPrices = getAllPairPrices;
exports.findArbitrageOpportunities = findArbitrageOpportunities;
exports.getItemValuation = getItemValuation;
const db_1 = __importDefault(require("../../core/config/db"));
const bot_fair_values_1 = require("./bot.fair-values");
const client_1 = require("@prisma/client");
/**
 * Get current prices for all active trade pairs
 */
async function getAllPairPrices() {
    const pairs = await db_1.default.techNetwork.findMany({
        where: { status: client_1.TechNetworkStatus.ACTIVE },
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
async function findArbitrageOpportunities() {
    const pairs = await getAllPairPrices();
    const opportunities = [];
    // Find Gold/USD price first (our anchor)
    const goldUsdPair = pairs.find(p => p.baseItemName.toLowerCase() === 'gold' && p.quoteAsset === 'P1X');
    const goldUsdRate = goldUsdPair?.lastPrice ?? 10000;
    // Group pairs by base item
    const pairsByItem = {};
    for (const pair of pairs) {
        const key = pair.baseItemName.toLowerCase();
        if (!pairsByItem[key])
            pairsByItem[key] = [];
        pairsByItem[key].push(pair);
    }
    // For each item with multiple pairs, check for arbitrage
    for (const [itemName, itemPairs] of Object.entries(pairsByItem)) {
        if (itemPairs.length < 2)
            continue; // Need at least 2 pairs
        const usdPair = itemPairs.find(p => p.quoteAsset === 'P1X');
        const goldPair = itemPairs.find(p => p.quoteAsset === 'ITEM' && p.quoteItemName?.toLowerCase() === 'gold');
        if (!usdPair || !goldPair)
            continue;
        const usdPrice = usdPair.lastPrice;
        const goldPrice = goldPair.lastPrice;
        if (usdPrice <= 0 || goldPrice <= 0)
            continue;
        const betterDeal = (0, bot_fair_values_1.findBetterDeal)(itemName, usdPrice, goldPrice, goldUsdRate);
        if (betterDeal !== 'EQUAL') {
            const goldPriceInUsd = goldPrice * goldUsdRate;
            const profitPercent = Math.abs(usdPrice - goldPriceInUsd) / Math.min(usdPrice, goldPriceInUsd);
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
function getItemValuation(itemName, currentPrice, quoteAsset) {
    const fair = (0, bot_fair_values_1.getFairValue)(itemName);
    if (!fair)
        return 'FAIR';
    const fairPrice = quoteAsset === 'P1X' ? fair.usdValue : fair.goldValue;
    const deviation = (currentPrice - fairPrice) / fairPrice;
    if (deviation > fair.volatility)
        return 'OVERVALUED';
    if (deviation < -fair.volatility)
        return 'UNDERVALUED';
    return 'FAIR';
}
//# sourceMappingURL=bot.arbitrage.js.map