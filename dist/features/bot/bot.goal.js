"use strict";
/**
 * Bot Goal & Planning Service
 *
 * V2 Feature: Goal-oriented trading with multi-step execution plans.
 *
 * Example flow:
 * 1. Bot sets goal: "Acquire 2 SpeedMaster"
 * 2. System checks: "What do I need? Gold or USD?"
 * 3. System creates plan: [Sell Fire → Buy Gold → Buy SpeedMaster]
 * 4. Bot executes plan step by step
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.selectGoalForBot = selectGoalForBot;
exports.generatePlan = generatePlan;
exports.setGoalForBot = setGoalForBot;
exports.clearGoalForBot = clearGoalForBot;
const db_1 = __importDefault(require("../../core/config/db"));
const client_1 = require("@prisma/client");
const bot_fair_values_1 = require("./bot.fair-values");
const bot_arbitrage_1 = require("./bot.arbitrage");
const logger_1 = __importDefault(require("../../core/config/logger"));
/**
 * Select a new goal for a bot based on its resources and market conditions
 */
async function selectGoalForBot(bot) {
    try {
        // Get bot's current inventory
        const userItems = await db_1.default.userItem.findMany({
            where: { userId: bot.userId, quantity: { gt: 0 } },
            include: { item: true },
        });
        const wallet = await db_1.default.wallet.findUnique({
            where: { userId: bot.userId },
            include: { poolBalances: true },
        });
        const p1xBalance = wallet
            ? wallet.poolBalances.reduce((sum, pb) => sum + Number(pb.p1xBalance), 0)
            : 0;
        // Get tradeable items
        const techNetworks = await db_1.default.techNetwork.findMany({
            where: { status: client_1.TechNetworkStatus.ACTIVE },
            include: { baseItem: true },
        });
        const tradeableItemIds = [...new Set(techNetworks.map(p => p.baseItemId))];
        // Check for arbitrage opportunities first
        const arbitrageOps = await (0, bot_arbitrage_1.findArbitrageOpportunities)();
        if (arbitrageOps.length > 0 && bot.strategy === 'ARBITRAGEUR') {
            // Target the item with best arbitrage opportunity
            const bestOp = arbitrageOps[0];
            const targetItem = techNetworks.find(p => p.baseItem.name.toLowerCase().replace(/\s+/g, '') === bestOp.itemName);
            if (targetItem) {
                return {
                    targetItemId: targetItem.baseItemId,
                    targetAction: 'ACQUIRE',
                    targetQuantity: 1,
                };
            }
        }
        // For VALUE_HUNTER: Find undervalued items to acquire
        if (bot.strategy === 'VALUE_HUNTER' || bot.strategy === 'TREND_FOLLOWER') {
            for (const pair of techNetworks) {
                const itemName = pair.baseItem.name.toLowerCase().replace(/\s+/g, '');
                const fairValue = (0, bot_fair_values_1.getFairValue)(itemName);
                if (!fairValue)
                    continue;
                const lastPrice = pair.lastPrice ? Number(pair.lastPrice) : 0;
                const quoteAsset = pair.quoteAsset === 'P1X' ? fairValue.usdValue : fairValue.goldValue;
                // If item is significantly undervalued AND we have funds
                if (lastPrice < quoteAsset * 0.85 && p1xBalance > lastPrice * 2) {
                    return {
                        targetItemId: pair.baseItemId,
                        targetAction: 'ACQUIRE',
                        targetQuantity: Math.min(3, Math.floor(p1xBalance / lastPrice / 2)),
                    };
                }
            }
        }
        // For bots with items: Consider liquidating overvalued items
        for (const userItem of userItems) {
            if (userItem.quantity < 1)
                continue;
            const itemName = userItem.item.name.toLowerCase().replace(/\s+/g, '');
            const fairValue = (0, bot_fair_values_1.getFairValue)(itemName);
            if (!fairValue)
                continue;
            const pair = techNetworks.find(p => p.baseItemId === userItem.itemId && p.quoteAsset === 'P1X');
            if (!pair)
                continue;
            const lastPrice = pair.lastPrice ? Number(pair.lastPrice) : 0;
            // If item is overvalued, consider selling
            if (lastPrice > fairValue.usdValue * 1.15) {
                return {
                    targetItemId: userItem.itemId,
                    targetAction: 'LIQUIDATE',
                    targetQuantity: Math.min(userItem.quantity, 2),
                };
            }
        }
        // Default: Random item acquisition if we have funds
        if (p1xBalance > 100 && tradeableItemIds.length > 0) {
            const randomItemId = tradeableItemIds[Math.floor(Math.random() * tradeableItemIds.length)];
            return {
                targetItemId: randomItemId,
                targetAction: 'ACQUIRE',
                targetQuantity: 1,
            };
        }
        return null;
    }
    catch (error) {
        logger_1.default.error('bot.goal.selectError', { botId: bot.id, error });
        return null;
    }
}
/**
 * Generate an execution plan for a goal
 */
async function generatePlan(bot, targetItemId, targetAction, targetQuantity) {
    try {
        const steps = [];
        // Get all relevant pairs for this item
        const pairs = await db_1.default.techNetwork.findMany({
            where: {
                baseItemId: targetItemId,
                status: client_1.TechNetworkStatus.ACTIVE,
            },
            include: { baseItem: true, quoteItem: true },
        });
        if (pairs.length === 0) {
            logger_1.default.warn('bot.plan.noPairs', { botId: bot.id, targetItemId });
            return null;
        }
        // Get bot resources
        const wallet = await db_1.default.wallet.findUnique({
            where: { userId: bot.userId },
            include: { poolBalances: true },
        });
        const p1xBalance = wallet
            ? wallet.poolBalances.reduce((sum, pb) => sum + Number(pb.p1xBalance), 0)
            : 0;
        const goldItem = await db_1.default.item.findFirst({
            where: { name: { contains: 'Gold', mode: 'insensitive' } },
        });
        const userGold = goldItem
            ? await db_1.default.userItem.findFirst({
                where: { userId: bot.userId, itemId: goldItem.id },
            })
            : null;
        const goldBalance = userGold?.quantity ?? 0;
        if (targetAction === 'ACQUIRE') {
            // Find best pair to buy from
            const usdPair = pairs.find(p => p.quoteAsset === 'P1X');
            const goldPair = pairs.find(p => p.quoteAsset === 'ITEM' && p.quoteItem?.name.toLowerCase() === 'gold');
            // Prefer USD if available
            if (usdPair && p1xBalance > 0) {
                const price = usdPair.lastPrice ? Number(usdPair.lastPrice) : 100;
                steps.push({
                    action: 'BUY',
                    techNetworkId: usdPair.id,
                    pairName: `${usdPair.baseItem.name}/USD`,
                    quantity: targetQuantity,
                    maxPrice: Math.round(price * 1.05),
                    quoteAsset: 'P1X',
                });
            }
            else if (goldPair && goldBalance > 0) {
                // If no USD, check if we need to get Gold first
                const goldPrice = goldPair.lastPrice ? Number(goldPair.lastPrice) : 1;
                const goldNeeded = goldPrice * targetQuantity;
                if (goldBalance < goldNeeded && goldItem) {
                    // Need to buy Gold first
                    const goldUsdPair = await db_1.default.techNetwork.findFirst({
                        where: {
                            baseItemId: goldItem.id,
                            quoteAsset: 'P1X',
                            status: client_1.TechNetworkStatus.ACTIVE,
                        },
                    });
                    if (goldUsdPair) {
                        steps.push({
                            action: 'BUY',
                            techNetworkId: goldUsdPair.id,
                            pairName: 'Gold/USD',
                            quantity: Math.ceil(goldNeeded - goldBalance),
                            maxPrice: 11000, // Fair value + buffer
                            quoteAsset: 'P1X',
                        });
                    }
                }
                steps.push({
                    action: 'BUY',
                    techNetworkId: goldPair.id,
                    pairName: `${goldPair.baseItem.name}/Gold`,
                    quantity: targetQuantity,
                    maxPrice: Math.round((goldPair.lastPrice ? Number(goldPair.lastPrice) : 1) * 1.05),
                    quoteAsset: 'ITEM',
                });
            }
        }
        else {
            // LIQUIDATE - sell item
            const usdPair = pairs.find(p => p.quoteAsset === 'P1X');
            if (usdPair) {
                const price = usdPair.lastPrice ? Number(usdPair.lastPrice) : 100;
                steps.push({
                    action: 'SELL',
                    techNetworkId: usdPair.id,
                    pairName: `${usdPair.baseItem.name}/USD`,
                    quantity: targetQuantity,
                    minPrice: Math.round(price * 0.95),
                    quoteAsset: 'P1X',
                });
            }
        }
        if (steps.length === 0) {
            return null;
        }
        return {
            steps,
            currentStepIndex: 0,
            targetItemId,
            targetQuantity,
            createdAt: new Date().toISOString(),
        };
    }
    catch (error) {
        logger_1.default.error('bot.plan.generateError', { botId: bot.id, error });
        return null;
    }
}
/**
 * Update bot with new goal and plan
 */
async function setGoalForBot(botId, targetItemId, targetAction, targetQuantity, plan) {
    await db_1.default.tradingBot.update({
        where: { id: botId },
        data: {
            targetItemId,
            targetAction,
            targetQuantity,
            currentStep: 'READY',
            planJson: plan,
            lastGoalAt: new Date(),
        },
    });
    logger_1.default.info('bot.goal.set', { botId, targetItemId, targetAction, targetQuantity });
}
/**
 * Clear bot goal after completion
 */
async function clearGoalForBot(botId) {
    await db_1.default.tradingBot.update({
        where: { id: botId },
        data: {
            targetItemId: null,
            targetAction: null,
            targetQuantity: null,
            currentStep: null,
            planJson: client_1.Prisma.DbNull,
        },
    });
    logger_1.default.info('bot.goal.cleared', { botId });
}
//# sourceMappingURL=bot.goal.js.map