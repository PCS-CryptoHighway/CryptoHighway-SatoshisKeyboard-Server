"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.makeTradeDecision = makeTradeDecision;
exports.selectRandomPair = selectRandomPair;
exports.shuffleAndSelect = shuffleAndSelect;
exports.randomDelay = randomDelay;
const bot_types_1 = require("./bot.types");
const bot_arbitrage_1 = require("./bot.arbitrage");
/**
 * Random number between min and max (inclusive)
 */
function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}
/**
 * Random float with precision
 */
function randomFloat(min, max, decimals = 2) {
    const value = Math.random() * (max - min) + min;
    return Number(value.toFixed(decimals));
}
/**
 * Random boolean with probability
 */
function randomBool(probability = 0.5) {
    return Math.random() < probability;
}
/**
 * Gaussian/Normal random using Box-Muller transform.
 * Returns a value centered around `mean` with standard deviation `stdDev`.
 * Clamps output between min and max.
 */
function gaussianRandom(mean, stdDev, min, max) {
    let u1 = Math.random();
    let u2 = Math.random();
    // Avoid log(0)
    while (u1 === 0)
        u1 = Math.random();
    const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
    let value = mean + z * stdDev;
    if (min !== undefined && value < min)
        value = min;
    if (max !== undefined && value > max)
        value = max;
    return value;
}
/**
 * MARKET_MAKER Strategy (SMART)
 * Places limit orders INSIDE the spread to provide real liquidity.
 * Uses Gaussian distribution for realistic price clustering.
 */
function marketMakerStrategy(pair, config, hasItems, hasUsd) {
    const snapshot = pair.snapshot;
    // Determine reference price:
    // Priority: Mid of spread > lastPrice > fallback
    const bestBid = snapshot?.bestBid ? parseFloat(snapshot.bestBid) : null;
    const bestAsk = snapshot?.bestAsk ? parseFloat(snapshot.bestAsk) : null;
    const lastPrice = parseFloat(pair.lastPrice ?? '0');
    let referencePrice;
    let currentSpread = 0;
    if (bestBid && bestAsk && bestBid > 0 && bestAsk > 0) {
        referencePrice = (bestBid + bestAsk) / 2; // Mid price
        currentSpread = (bestAsk - bestBid) / referencePrice; // Percentage spread
    }
    else if (lastPrice > 0) {
        referencePrice = lastPrice;
        currentSpread = config.priceDeviation; // Use config as fallback spread
    }
    else {
        referencePrice = randomInt(10, 100); // New pair fallback
        currentSpread = config.priceDeviation;
    }
    // Market makers can place orders as long as they have resources
    const canBuy = hasUsd;
    const canSell = hasItems;
    if (!canBuy && !canSell) {
        return { action: 'SKIP', type: 'LIMIT', quantity: 0, techNetworkId: pair.id };
    }
    // Intelligent side selection:
    // If spread is wide, try to place ON BOTH SIDES alternately (50/50).
    // If canBuy only -> BUY, if canSell only -> SELL.
    const action = canBuy && (!canSell || randomBool(0.5)) ? 'BUY' : 'SELL';
    // Smart pricing: Place order INSIDE the spread to tighten it.
    // Use Gaussian to cluster prices near the reference, with small variance.
    const halfSpread = Math.max(0.005, currentSpread / 2); // At least 0.5% from mid
    const priceVariance = referencePrice * halfSpread * 0.5; // Tight variance
    let price;
    if (action === 'BUY') {
        // Place bid slightly below mid, but above current bestBid to improve spread
        const targetBid = referencePrice * (1 - halfSpread * 0.3); // Aim for 30% inside half-spread
        price = gaussianRandom(targetBid, priceVariance, 1, referencePrice);
    }
    else {
        // Place ask slightly above mid, but below current bestAsk to improve spread
        const targetAsk = referencePrice * (1 + halfSpread * 0.3);
        price = gaussianRandom(targetAsk, priceVariance, referencePrice, referencePrice * 2);
    }
    const quantity = randomInt(config.minQuantity, config.maxQuantity);
    return {
        action,
        type: 'LIMIT',
        quantity,
        price: String(Math.max(1, Math.round(price))),
        techNetworkId: pair.id,
    };
}
/**
 * RANDOM_TRADER Strategy
 * Randomly places market or limit orders to generate volume
 * MARKET orders require counter-orders, LIMIT orders create liquidity
 */
function randomTraderStrategy(pair, config, hasItems, hasUsd) {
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
        return { action: 'SKIP', type: 'MARKET', quantity: 0, techNetworkId: pair.id };
    }
    // Decide if we want to try a market order
    const wantsMarket = randomBool(config.marketOrderProbability);
    if (wantsMarket && (canMarketBuy || canMarketSell)) {
        // Market order path - requires counter-orders
        const action = canMarketBuy && (!canMarketSell || randomBool(0.5)) ? 'BUY' : 'SELL';
        const maxQty = action === 'BUY'
            ? Math.min(config.maxQuantity, snapshot?.availableForSale ?? config.maxQuantity)
            : Math.min(config.maxQuantity, snapshot?.availableForBuy ?? config.maxQuantity);
        const quantity = randomInt(config.minQuantity, Math.max(config.minQuantity, maxQty));
        return { action, type: 'MARKET', quantity, techNetworkId: pair.id };
    }
    // Limit order path - creates liquidity, no counter-orders needed
    const action = canLimitBuy && (!canLimitSell || randomBool(0.5)) ? 'BUY' : 'SELL';
    const quantity = randomInt(config.minQuantity, config.maxQuantity);
    const deviation = config.priceDeviation;
    const price = action === 'BUY'
        ? lastPrice * (1 - deviation * Math.random())
        : lastPrice * (1 + deviation * Math.random());
    return {
        action,
        type: 'LIMIT',
        quantity,
        price: String(Math.max(1, Math.round(price))),
        techNetworkId: pair.id,
    };
}
/**
 * TREND_FOLLOWER Strategy
 * Buys when price is rising, sells when falling
 * MARKET orders require counter-orders, LIMIT orders create liquidity
 */
function trendFollowerStrategy(pair, config, hasItems, hasUsd) {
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
        return { action: 'SKIP', type: 'MARKET', quantity: 0, techNetworkId: pair.id };
    }
    // Follow the trend for direction decision
    let action;
    if (change24h > 0 && canLimitBuy) {
        action = 'BUY'; // Price rising, buy
    }
    else if (change24h < 0 && canLimitSell) {
        action = 'SELL'; // Price falling, sell
    }
    else if (canLimitBuy) {
        action = 'BUY';
    }
    else {
        action = 'SELL';
    }
    const quantity = randomInt(config.minQuantity, config.maxQuantity);
    // Try market order if counter-orders exist
    const wantsMarket = randomBool(config.marketOrderProbability);
    const canMarket = (action === 'BUY' && hasCounterSellOrders) || (action === 'SELL' && hasCounterBuyOrders);
    if (wantsMarket && canMarket) {
        return { action, type: 'MARKET', quantity, techNetworkId: pair.id };
    }
    // Limit order - creates liquidity
    const deviation = config.priceDeviation;
    const price = action === 'BUY'
        ? lastPrice * (1 - deviation * 0.5 * Math.random())
        : lastPrice * (1 + deviation * 0.5 * Math.random());
    return {
        action,
        type: 'LIMIT',
        quantity,
        price: String(Math.max(1, Math.round(price))),
        techNetworkId: pair.id,
    };
}
/**
 * VALUE_HUNTER Strategy (SMART - Fair Value Aware)
 * Buys undervalued items, sells overvalued items.
 * Uses Fair Value config to determine if price is good.
 */
function valueHunterStrategy(pair, config, hasItems, hasUsd) {
    const lastPrice = parseFloat(pair.lastPrice ?? '0');
    const itemName = pair.baseItemName.toLowerCase().replace(/\s+/g, '');
    // Determine quote asset type
    const quoteType = pair.quoteAsset === 'P1X' ? 'P1X' : 'GOLD';
    // Check valuation
    const valuation = (0, bot_arbitrage_1.getItemValuation)(itemName, lastPrice, quoteType);
    // Skip if no resources
    if (!hasUsd && !hasItems) {
        return { action: 'SKIP', type: 'LIMIT', quantity: 0, techNetworkId: pair.id };
    }
    // Undervalued: BUY if we have funds
    if (valuation === 'UNDERVALUED' && hasUsd) {
        const quantity = randomInt(config.minQuantity, config.maxQuantity);
        // Place buy order slightly above current price to get filled
        const price = lastPrice * 1.02;
        return {
            action: 'BUY',
            type: 'LIMIT',
            quantity,
            price: String(Math.max(1, Math.round(price))),
            techNetworkId: pair.id,
        };
    }
    // Overvalued: SELL if we have items
    if (valuation === 'OVERVALUED' && hasItems) {
        const quantity = randomInt(config.minQuantity, config.maxQuantity);
        // Place sell order slightly below current price to get filled
        const price = lastPrice * 0.98;
        return {
            action: 'SELL',
            type: 'LIMIT',
            quantity,
            price: String(Math.max(1, Math.round(price))),
            techNetworkId: pair.id,
        };
    }
    // Price is fair - skip or make small random trade
    if (randomBool(0.3)) {
        // 30% chance to make a random trade anyway
        return randomTraderStrategy(pair, config, hasItems, hasUsd);
    }
    return { action: 'SKIP', type: 'LIMIT', quantity: 0, techNetworkId: pair.id };
}
/**
 * Make trading decision based on bot strategy
 */
function makeTradeDecision(strategy, pair, config = bot_types_1.DEFAULT_BOT_CONFIG, hasItems = true, hasUsd = true) {
    switch (strategy) {
        case 'MARKET_MAKER':
            return marketMakerStrategy(pair, config, hasItems, hasUsd);
        case 'RANDOM_TRADER':
            return randomTraderStrategy(pair, config, hasItems, hasUsd);
        case 'TREND_FOLLOWER':
            // V2: TREND_FOLLOWER now acts as VALUE_HUNTER (fair value aware)
            return valueHunterStrategy(pair, config, hasItems, hasUsd);
        case 'VALUE_HUNTER':
            return valueHunterStrategy(pair, config, hasItems, hasUsd);
        case 'ARBITRAGEUR':
            // V2: Arbitrageur uses value hunting for now; full cross-pair in Phase 3
            return valueHunterStrategy(pair, config, hasItems, hasUsd);
        default:
            return randomTraderStrategy(pair, config, hasItems, hasUsd);
    }
}
/**
 * Select a random trade pair from available pairs
 */
function selectRandomPair(pairs) {
    if (pairs.length === 0)
        return null;
    return pairs[randomInt(0, pairs.length - 1)];
}
/**
 * Shuffle array and select percentage of items
 */
function shuffleAndSelect(arr, minPercent, maxPercent) {
    const shuffled = [...arr].sort(() => Math.random() - 0.5);
    const percent = randomFloat(minPercent, maxPercent);
    const count = Math.max(1, Math.floor(shuffled.length * percent));
    return shuffled.slice(0, count);
}
/**
 * Random delay for natural trading behavior
 */
function randomDelay(minMs, maxMs) {
    const delay = randomInt(minMs, maxMs);
    return new Promise(resolve => setTimeout(resolve, delay));
}
//# sourceMappingURL=bot.strategy.js.map