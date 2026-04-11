"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BotPricer = void 0;
const db_1 = __importDefault(require("../../core/config/db"));
/**
 * Bot Pricer
 * Handles advanced pricing logic:
 * 1. Cross-Pair Parity (Gold -> USD)
 * 2. Scarcity Premium (Low liquidity -> Higher price)
 */
class BotPricer {
    /**
     * Calculate Implied USD Price from Gold Pair
     * e.g. 20 Gold * $500/Gold = $10,000
     */
    static async getImpliedUsdPrice(itemId) {
        // 1. Find Item/Gold pair
        const goldPair = await db_1.default.techNetwork.findFirst({
            where: {
                baseItemId: itemId,
                quoteAsset: 'ITEM',
                quoteItem: { itemCode: 'GOLD' }, // Assuming GOLD is item code
                status: 'ACTIVE',
            },
        });
        if (!goldPair || !goldPair.lastPrice)
            return null;
        // 2. Find Gold/USD pair (The Anchor)
        // We assume there's a reference price for Gold in USD.
        // This could be a static config, a literal pair, or an external oracle.
        // For this game economy, let's look for GOLD/USD pair.
        // Attempt to find GOLD item first to get its ID
        const goldItem = await db_1.default.item.findUnique({ where: { itemCode: 'GOLD' } });
        if (!goldItem)
            return null;
        const goldUsdPair = await db_1.default.techNetwork.findFirst({
            where: {
                baseItemId: goldItem.id,
                quoteAsset: 'P1X',
                status: 'ACTIVE',
            },
        });
        // If no active trading for GOLD/USD, fallback to a system constant or last known
        const goldPriceUsd = goldUsdPair?.lastPrice
            ? parseFloat(goldUsdPair.lastPrice.toString())
            : 500; // Fallback $500
        const itemPriceInGold = parseFloat(goldPair.lastPrice.toString());
        return itemPriceInGold * goldPriceUsd;
    }
    /**
     * Calculate Scarcity Premium Multiplier
     * Returns > 1.0 if items are scarce relative to supply
     */
    static async getScarcityPremium(itemId, snapshot) {
        const item = await db_1.default.item.findUnique({
            where: { id: itemId },
            // @ts-ignore
            select: { circulatingSupply: true },
        });
        if (!item)
            return 1.0;
        // @ts-ignore
        const circulating = Number(item.circulatingSupply);
        if (circulating === 0)
            return 1.0; // Infinite abundance assumption or error
        const listedCount = snapshot.availableForSale;
        // Rule: If listed < 10% of circulating, apply multiplier
        const ratio = listedCount / circulating;
        if (ratio < 0.1) {
            // Linear interpolation:
            // 10% ratio -> 1.0x
            // 0% ratio -> 5.0x (Max premium)
            // Formula: 1 + (0.10 - ratio) * 40 => 0.1 diff * 40 = +4 = 5x
            // Adjusted for saner curve:
            const premium = 1 + (0.1 - ratio) * 10; // Max 2x at 0%
            return Math.min(premium, 2.0);
        }
        return 1.0;
    }
}
exports.BotPricer = BotPricer;
//# sourceMappingURL=bot.pricer.js.map