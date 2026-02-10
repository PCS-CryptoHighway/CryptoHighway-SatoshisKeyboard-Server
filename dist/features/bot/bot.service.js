"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.setupTradingBots = setupTradingBots;
exports.seedBotInventories = seedBotInventories;
exports.getActiveBots = getActiveBots;
exports.listBots = listBots;
exports.toggleBot = toggleBot;
exports.deleteAllBots = deleteAllBots;
exports.executeBotTrade = executeBotTrade;
exports.runAllBotTrades = runAllBotTrades;
const uuid_1 = require("uuid");
const client_1 = require("@prisma/client");
const db_1 = __importDefault(require("../../core/config/db"));
const logger_1 = __importDefault(require("../../core/config/logger"));
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const bot_types_1 = require("./bot.types");
const bot_strategy_1 = require("./bot.strategy");
const market_order_service_1 = require("../marketplace/order/market.order.service");
const trade_pair_service_1 = require("../marketplace/pair/trade.pair.service");
const bot_context_1 = require("./bot.context");
const bot_arbitrage_executor_1 = require("./bot.arbitrage-executor");
/**
 * Random integer between min and max (inclusive)
 */
function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}
/**
 * Pick random strategy based on distribution
 */
function pickStrategy(distribution) {
    const strategies = [
        'MARKET_MAKER',
        'RANDOM_TRADER',
        'TREND_FOLLOWER',
        'VALUE_HUNTER',
        'ARBITRAGEUR',
    ];
    if (!distribution) {
        return strategies[randomInt(0, strategies.length - 1)];
    }
    const total = Object.values(distribution).reduce((sum, val) => sum + (val ?? 0), 0);
    const rand = Math.random() * total;
    let cumulative = 0;
    for (const [strategy, weight] of Object.entries(distribution)) {
        cumulative += weight ?? 0;
        if (rand <= cumulative) {
            return strategy;
        }
    }
    return 'RANDOM_TRADER';
}
/**
 * Create a single bot user with wallet and role
 */
async function createBotUser(index, usdBalance) {
    const botId = `bot_${(0, uuid_1.v4)()}`;
    const result = await db_1.default.$transaction(async (tx) => {
        // Create user
        const user = await tx.user.create({
            data: {
                id: botId,
                email: `bot_${index}@cryptohighway.internal`,
                username: `trader_${index}`,
                provider: 'SYSTEM',
                platform: 'SERVER',
                identities: {},
                status: 'ACTIVE',
                isBot: true,
            },
        });
        // Create wallet with balance
        await tx.wallet.create({
            data: {
                userId: user.id,
                usdBalance: new client_1.Prisma.Decimal(usdBalance),
            },
        });
        // Assign USER role
        const userRole = await tx.role.findUnique({ where: { name: 'USER' } });
        if (userRole) {
            await tx.userRole.create({
                data: {
                    userId: user.id,
                    roleId: userRole.id,
                    assignedBy: 'SYSTEM',
                },
            });
        }
        return user.id;
    });
    return result;
}
/**
 * Setup trading bots - creates users, wallets, and bot records
 */
async function setupTradingBots(options) {
    try {
        logger_1.default.info('bot.setup.start', { options });
        const existingBots = await db_1.default.tradingBot.count();
        if (existingBots > 0) {
            throw new error_1.HttpError(400, 'Bots already exist. Delete existing bots first.');
        }
        const createdBots = [];
        for (let i = 1; i <= options.count; i++) {
            const usdBalance = randomInt(options.usdBalanceRange[0], options.usdBalanceRange[1]);
            const userId = await createBotUser(i, usdBalance);
            const strategy = pickStrategy(options.strategyDistribution);
            await db_1.default.tradingBot.create({
                data: {
                    userId,
                    strategy,
                    isActive: true,
                    config: bot_types_1.DEFAULT_BOT_CONFIG,
                },
            });
            createdBots.push(userId);
            logger_1.default.debug('bot.created', { index: i, userId, strategy });
        }
        logger_1.default.info('bot.setup.complete', { created: createdBots.length });
        return { created: createdBots.length };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        logger_1.default.error('bot.setup.error', { error });
        throw (0, problems_1.prismaProblems)(error, 'TradingBot');
    }
}
/**
 * Seed bot inventories with items
 */
async function seedBotInventories() {
    try {
        logger_1.default.info('bot.seedInventory.start');
        // Get all items
        const items = await db_1.default.item.findMany({
            where: { status: 'ACTIVE' },
            select: { id: true, name: true },
        });
        if (items.length === 0) {
            logger_1.default.warn('bot.seedInventory.noItems');
            return { seeded: 0 };
        }
        // Get all bots
        const bots = await db_1.default.tradingBot.findMany({
            where: { isActive: true },
            include: { user: true },
        });
        let seededCount = 0;
        for (const bot of bots) {
            // Each bot gets 2-5 random items
            const selectedItems = (0, bot_strategy_1.shuffleAndSelect)(items, 0.2, 0.5);
            for (const item of selectedItems) {
                const quantity = randomInt(5, 50);
                // Upsert to handle existing records
                await db_1.default.userItem.upsert({
                    where: {
                        user_item_unique_user_item: {
                            userId: bot.userId,
                            itemId: item.id,
                            level: 0, // Bots always get level 0 items
                        },
                    },
                    update: {
                        quantity: { increment: quantity },
                    },
                    create: {
                        userId: bot.userId,
                        itemId: item.id,
                        level: 0,
                        quantity,
                    },
                });
                seededCount++;
            }
        }
        logger_1.default.info('bot.seedInventory.complete', { seeded: seededCount });
        return { seeded: seededCount };
    }
    catch (error) {
        logger_1.default.error('bot.seedInventory.error', { error });
        throw (0, problems_1.prismaProblems)(error, 'UserItem');
    }
}
/**
 * Get all active trading bots
 */
async function getActiveBots() {
    const bots = await db_1.default.tradingBot.findMany({
        where: { isActive: true },
    });
    return bots.map(bot => ({
        ...bot,
        config: bot.config ?? bot_types_1.DEFAULT_BOT_CONFIG,
    }));
}
/**
 * Get all trading bots (admin)
 */
async function listBots() {
    return db_1.default.tradingBot.findMany({
        orderBy: { createdAt: 'desc' },
    });
}
/**
 * Toggle bot active status
 */
async function toggleBot(botId) {
    const bot = await db_1.default.tradingBot.findUnique({ where: { id: botId } });
    if (!bot) {
        throw new error_1.HttpError(404, 'Bot not found');
    }
    return db_1.default.tradingBot.update({
        where: { id: botId },
        data: { isActive: !bot.isActive },
    });
}
/**
 * Delete all bots
 */
async function deleteAllBots() {
    try {
        logger_1.default.info('bot.deleteAll.start');
        // Get all bot user IDs
        const bots = await db_1.default.tradingBot.findMany({
            select: { userId: true },
        });
        const userIds = bots.map(b => b.userId);
        // Delete in order: TradingBot -> User (cascades wallet, items, etc.)
        await db_1.default.tradingBot.deleteMany();
        await db_1.default.user.deleteMany({
            where: { id: { in: userIds } },
        });
        logger_1.default.info('bot.deleteAll.complete', { deleted: userIds.length });
        return { deleted: userIds.length };
    }
    catch (error) {
        logger_1.default.error('bot.deleteAll.error', { error });
        throw (0, problems_1.prismaProblems)(error, 'TradingBot');
    }
}
/**
 * Execute a single bot trade
 */
async function executeBotTrade(bot) {
    try {
        // V2: ARBITRAGEUR bots try cross-pair arbitrage first
        if (bot.strategy === 'ARBITRAGEUR') {
            const arbResult = await (0, bot_arbitrage_executor_1.executeArbitrage)(bot);
            if (arbResult.success && arbResult.buyOrderId) {
                logger_1.default.info('bot.arbitrage.executed', {
                    botId: bot.id,
                    opportunity: arbResult.opportunity?.itemName,
                    profitPercent: arbResult.opportunity?.profitPercent,
                });
                return {
                    botId: bot.id,
                    userId: bot.userId,
                    success: true,
                    action: 'BUY', // Arbitrage is primarily a buy action
                    orderId: arbResult.buyOrderId,
                };
            }
            // If no arbitrage opportunity, fall through to normal trading
        }
        // Get active trade pairs
        const pairsResult = await (0, trade_pair_service_1.listTradePairs)();
        const pairs = pairsResult.data;
        if (pairs.length === 0) {
            return {
                botId: bot.id,
                userId: bot.userId,
                success: false,
                action: 'SKIP',
                error: 'No active trade pairs',
            };
        }
        // Select random pair
        const pair = (0, bot_strategy_1.selectRandomPair)(pairs);
        if (!pair) {
            return {
                botId: bot.id,
                userId: bot.userId,
                success: false,
                action: 'SKIP',
                error: 'No pair selected',
            };
        }
        // Get snapshot for the pair
        const snapshotResult = await (0, market_order_service_1.getMarketSnapshot)(pair.id);
        const pairWithSnapshot = { ...pair, snapshot: snapshotResult };
        // Check bot resources
        const wallet = await db_1.default.wallet.findUnique({ where: { userId: bot.userId } });
        const hasUsd = wallet ? Number(wallet.usdBalance) > bot.config.minUsdBalance : false;
        const userItem = await db_1.default.userItem.findFirst({
            where: {
                userId: bot.userId,
                itemId: pair.baseItemId,
                quantity: { gte: bot.config.minQuantity },
            },
        });
        const hasItems = !!userItem;
        // Make trading decision
        const decision = (0, bot_strategy_1.makeTradeDecision)(bot.strategy, pairWithSnapshot, bot.config, hasItems, hasUsd);
        if (decision.action === 'SKIP') {
            return {
                botId: bot.id,
                userId: bot.userId,
                success: true,
                action: 'SKIP',
                tradePairId: pair.id,
            };
        }
        // Execute trade with bot context
        await (0, bot_context_1.runWithBotContext)(bot.userId, async () => {
            // Import dynamically to avoid circular dependency
            const { marketBuy, marketSell, createMarketOrder } = await Promise.resolve().then(() => __importStar(require('../marketplace/order/market.order.service')));
            if (decision.type === 'MARKET') {
                if (decision.action === 'BUY') {
                    await marketBuy({
                        userId: bot.userId,
                        tradePairId: decision.tradePairId,
                        quantity: decision.quantity,
                    });
                }
                else {
                    await marketSell({
                        userId: bot.userId,
                        tradePairId: decision.tradePairId,
                        quantity: decision.quantity,
                    });
                }
            }
            else {
                // LIMIT order
                await createMarketOrder({
                    userId: bot.userId,
                    tradePairId: decision.tradePairId,
                    side: decision.action,
                    type: 'LIMIT',
                    price: decision.price,
                    quantity: decision.quantity,
                });
            }
        });
        // Update bot stats
        await db_1.default.tradingBot.update({
            where: { id: bot.id },
            data: {
                lastTradeAt: new Date(),
                tradeCount: { increment: 1 },
            },
        });
        logger_1.default.info('bot.trade.executed', {
            botId: bot.id,
            action: decision.action,
            type: decision.type,
            quantity: decision.quantity,
            tradePairId: decision.tradePairId,
        });
        return {
            botId: bot.id,
            userId: bot.userId,
            success: true,
            action: decision.action,
            quantity: decision.quantity,
            tradePairId: decision.tradePairId,
        };
    }
    catch (error) {
        logger_1.default.error('bot.trade.error', { botId: bot.id, error: error.message });
        return {
            botId: bot.id,
            userId: bot.userId,
            success: false,
            error: error.message,
        };
    }
}
/**
 * Run all active bots (called by scheduler)
 */
async function runAllBotTrades() {
    const activeBots = await getActiveBots();
    if (activeBots.length === 0) {
        logger_1.default.info('bot.runAll.noBots');
        return [];
    }
    // Select 30-50% of bots to trade
    const selectedBots = (0, bot_strategy_1.shuffleAndSelect)(activeBots, 0.3, 0.5);
    logger_1.default.info('bot.runAll.start', { total: activeBots.length, selected: selectedBots.length });
    const results = [];
    for (const bot of selectedBots) {
        const result = await executeBotTrade(bot);
        results.push(result);
        // Random delay between trades (500ms - 3s)
        await (0, bot_strategy_1.randomDelay)(500, 3000);
    }
    const successful = results.filter(r => r.success && r.action !== 'SKIP').length;
    logger_1.default.info('bot.runAll.complete', { total: results.length, successful });
    return results;
}
//# sourceMappingURL=bot.service.js.map