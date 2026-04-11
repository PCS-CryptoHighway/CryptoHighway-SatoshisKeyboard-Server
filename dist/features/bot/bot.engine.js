"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BotEngine = exports.VolumeBotStrategy = exports.MarketMakerStrategy = exports.AbstractStrategy = void 0;
const client_1 = require("@prisma/client");
const db_1 = __importDefault(require("../../core/config/db"));
const logger_1 = __importDefault(require("../../core/config/logger"));
const market_deployment_service_1 = require("../marketplace/deployment/market.deployment.service");
const bot_pricer_1 = require("./bot.pricer");
// --- Helpers ---
function randInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}
function gaussianRandom(mean, stdDev) {
    const u = 1 - Math.random();
    const v = Math.random();
    const z = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
    return z * stdDev + mean;
}
/**
 * Abstract Strategy - Base for all bot behaviors
 */
class AbstractStrategy {
    bot;
    constructor(bot) {
        this.bot = bot;
    }
    /**
     * GARDENER LOGIC: Cancel stale and far-from-price orders
     */
    async cancelStaleOrders(pair) {
        const STALE_MINUTES = 60; // 1 hour TTL
        const PRICE_DEVIATION_THRESHOLD = 0.15; // 15% away from price
        // Get open orders
        const openOrders = await db_1.default.marketDeployment.findMany({
            where: {
                userId: this.bot.userId,
                techNetworkId: pair.id,
                status: { in: [client_1.MarketDeploymentStatus.OPEN, client_1.MarketDeploymentStatus.PARTIAL] },
            },
        });
        if (openOrders.length === 0)
            return;
        const currentPrice = parseFloat(pair.lastPrice ?? '0');
        if (currentPrice === 0)
            return; // No price data, skip smart cancellation
        for (const order of openOrders) {
            let shouldCancel = false;
            let reason = '';
            // 1. TTL Check
            const ageMinutes = (new Date().getTime() - new Date(order.createdAt).getTime()) / 60000;
            if (ageMinutes > STALE_MINUTES) {
                shouldCancel = true;
                reason = `TTL > ${STALE_MINUTES}m`;
            }
            // 2. Price Deviation Check
            const orderPrice = order.price ? parseFloat(order.price.toString()) : 0;
            if (!shouldCancel && orderPrice > 0) {
                const deviation = Math.abs((orderPrice - currentPrice) / currentPrice);
                if (deviation > PRICE_DEVIATION_THRESHOLD) {
                    shouldCancel = true;
                    reason = `Deviation > ${Math.round(PRICE_DEVIATION_THRESHOLD * 100)}%`;
                }
            }
            if (shouldCancel) {
                try {
                    await (0, market_deployment_service_1.cancelMarketDeployment)({ orderId: order.id, userId: this.bot.userId });
                    logger_1.default.info(`[${this.getName()}] Gardener: Cancelled order ${order.id}. Reason: ${reason}`);
                }
                catch (e) {
                    logger_1.default.warn(`[${this.getName()}] Gardener: Failed to cancel ${order.id}: ${e.message}`);
                }
            }
        }
    }
    /**
     * Get portfolio status (Inventory and Balance)
     */
    async getPortfolioStatus(pair) {
        const [wallet, userItem] = await Promise.all([
            db_1.default.wallet.findUnique({
                where: { userId: this.bot.userId },
                include: { poolBalances: true },
            }),
            db_1.default.userItem.findFirst({
                where: { userId: this.bot.userId, itemId: pair.baseItemId },
            }),
        ]);
        return {
            usd: wallet
                ? wallet.poolBalances.reduce((sum, pb) => sum + Number(pb.p1xBalance), 0)
                : 0,
            itemQty: userItem?.quantity ?? 0,
        };
    }
}
exports.AbstractStrategy = AbstractStrategy;
/**
 * Market Maker Strategy V2 (Smart Dual Listing)
 * - Uses Cross-Pair Parity to value items in USD based on Gold price.
 * - Splits inventory intelligently between pairs.
 */
class MarketMakerStrategy extends AbstractStrategy {
    getName() {
        return 'MarketMakerV2';
    }
    async execute(pair) {
        // 1. Gardener: Clean up mess
        await this.cancelStaleOrders(pair);
        // 2. Get Market Data
        const snapshot = await (0, market_deployment_service_1.getMarketSnapshot)(pair.id);
        const lastPrice = parseFloat(pair.lastPrice ?? '0');
        // Determine Reference Price (Cross-Pair Aware)
        let refPrice = lastPrice;
        // If this is a USD pair, check for Gold Parity Price
        if (pair.quoteAsset === 'P1X') {
            const impliedPrice = await bot_pricer_1.BotPricer.getImpliedUsdPrice(pair.baseItemId);
            if (impliedPrice) {
                // Check Scarcity Premium
                const scarcityMult = await bot_pricer_1.BotPricer.getScarcityPremium(pair.baseItemId, snapshot);
                refPrice = impliedPrice * scarcityMult;
                if (scarcityMult > 1.0) {
                    logger_1.default.info(`[MarketMakerV2] Scarcity Premium Active: ${scarcityMult}x`);
                }
            }
            else if (lastPrice === 0) {
                refPrice = randInt(10, 100);
            }
        }
        else {
            // For ITEM pairs (e.g. Gold), rely on market or fallback
            if (lastPrice === 0)
                refPrice = randInt(10, 100);
        }
        // 3. Portfolio & Dual Listing Logic
        const portfolio = await this.getPortfolioStatus(pair);
        const availableItems = portfolio.itemQty;
        // Check if we already have orders on THIS pair
        const myOrders = await db_1.default.marketDeployment.count({
            where: {
                userId: this.bot.userId,
                techNetworkId: pair.id,
                status: { in: ['OPEN', 'PARTIAL'] },
            },
        });
        // Smart Allocation Limit:
        const TARGET_ALLOCATION_PCT = 0.5; // Target 50% max per pair
        const maxOrdersForPair = Math.max(1, Math.floor(availableItems * TARGET_ALLOCATION_PCT));
        // If inventory > 1, enforce split limit
        if (availableItems > 1 && myOrders >= maxOrdersForPair) {
            return;
        }
        // 4. Execution
        const isTaker = Math.random() < 0.1;
        if (isTaker) {
            await this.executeTaker(pair, portfolio, snapshot);
        }
        else {
            await this.executeMaker(pair, portfolio, refPrice, availableItems, snapshot);
        }
    }
    async executeMaker(pair, portfolio, refPrice, availableItems, snapshot) {
        let side;
        // Inventory == 1 Special Logic
        if (availableItems === 1) {
            // Only list on the "drier" side or 50/50
            const isDry = snapshot.availableForSale < 5;
            if (!isDry && Math.random() > 0.5) {
                return; // Skip to save for other pair
            }
        }
        const canBuy = portfolio.usd > refPrice * this.bot.config.minQuantity;
        const canSell = portfolio.itemQty >= this.bot.config.minQuantity;
        if (canBuy && canSell) {
            side = Math.random() > 0.5 ? 'BUY' : 'SELL';
        }
        else if (canBuy) {
            side = 'BUY';
        }
        else if (canSell) {
            side = 'SELL';
        }
        else {
            return;
        }
        const SPREAD_PCT = 0.02;
        const quantity = Math.max(1, randInt(this.bot.config.minQuantity, Math.min(this.bot.config.maxQuantity, availableItems)));
        let price;
        if (side === 'BUY') {
            price = refPrice * (1 - SPREAD_PCT / 2);
            price = gaussianRandom(price, price * 0.005);
        }
        else {
            price = refPrice * (1 + SPREAD_PCT / 2);
            price = gaussianRandom(price, price * 0.005);
        }
        if (price <= 0)
            price = 0.01;
        try {
            await (0, market_deployment_service_1.createMarketDeployment)({
                userId: this.bot.userId,
                techNetworkId: pair.id,
                side,
                type: 'LIMIT',
                price: price.toFixed(8),
                quantity,
            });
            logger_1.default.info(`[MMv2] ${side} ${quantity} @ ${price.toFixed(2)} (${pair.quoteAsset})`);
        }
        catch (e) {
            // Ignore
        }
    }
    async executeTaker(pair, portfolio, snapshot) {
        const canBuy = portfolio.usd > 10 && snapshot.availableForSale > 0;
        const canSell = portfolio.itemQty > 1 && snapshot.availableForBuy > 0;
        if (!canBuy && !canSell)
            return;
        const side = canBuy && (!canSell || Math.random() > 0.5) ? 'BUY' : 'SELL';
        const quantity = randInt(1, 3);
        try {
            if (side === 'BUY') {
                await (0, market_deployment_service_1.marketBuy)({ userId: this.bot.userId, techNetworkId: pair.id, quantity });
            }
            else {
                await (0, market_deployment_service_1.marketSell)({ userId: this.bot.userId, techNetworkId: pair.id, quantity });
            }
            logger_1.default.info(`[MMv2] Taker ${side} ${quantity}`);
        }
        catch (e) {
            // Ignore
        }
    }
}
exports.MarketMakerStrategy = MarketMakerStrategy;
/**
 * Volume Bot Strategy
 * - Aggressive Taker (Trades frequently to paint candles)
 * - Self-destructively trades against own orders if needed (Wash trading simulation for testnet)
 */
class VolumeBotStrategy extends AbstractStrategy {
    getName() {
        return 'VolumeBot';
    }
    async execute(pair) {
        // 1. Portfolio Check
        const portfolio = await this.getPortfolioStatus(pair);
        // 2. Market liquidity check
        const snapshot = await (0, market_deployment_service_1.getMarketSnapshot)(pair.id);
        const canBuy = portfolio.usd > 10;
        const canSell = portfolio.itemQty > 1;
        if (!canBuy && !canSell)
            return;
        // 3. Random Taker Action
        const side = canBuy && (!canSell || Math.random() > 0.5) ? 'BUY' : 'SELL';
        const quantity = randInt(1, 5);
        try {
            if (side === 'BUY') {
                // Check if there is anything to buy
                if (snapshot.availableForSale < quantity)
                    return;
                await (0, market_deployment_service_1.marketBuy)({ userId: this.bot.userId, techNetworkId: pair.id, quantity });
            }
            else {
                if (snapshot.availableForBuy < quantity)
                    return;
                await (0, market_deployment_service_1.marketSell)({ userId: this.bot.userId, techNetworkId: pair.id, quantity });
            }
            logger_1.default.info(`[VolumeBot] 🚀 ${side} ${quantity}`);
        }
        catch (e) {
            // Ignore
        }
    }
}
exports.VolumeBotStrategy = VolumeBotStrategy;
/**
 * Bot Engine - The Orchestrator
 */
class BotEngine {
    static getStrategy(bot) {
        switch (bot.strategy) {
            case 'MARKET_MAKER':
                return new MarketMakerStrategy(bot);
            case 'VALUE_HUNTER':
                return new MarketMakerStrategy(bot); // Fallback to MM for now
            case 'RANDOM_TRADER':
                return new VolumeBotStrategy(bot); // Use Volume strategy for randoms
            default:
                return new MarketMakerStrategy(bot);
        }
    }
    static async runBot(bot, pairs) {
        try {
            const strategy = this.getStrategy(bot);
            // Select random pair
            const pair = pairs[randInt(0, pairs.length - 1)];
            await strategy.execute(pair);
            // Update stats
            await db_1.default.tradingBot.update({
                where: { id: bot.id },
                data: {
                    lastTradeAt: new Date(),
                    tradeCount: { increment: 1 },
                },
            });
        }
        catch (error) {
            logger_1.default.error(`[BotEngine] Error executing bot ${bot.id}: ${error.message}`);
        }
    }
}
exports.BotEngine = BotEngine;
//# sourceMappingURL=bot.engine.js.map