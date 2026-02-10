import { v4 as uuidv4 } from 'uuid';
import { BotStrategy, Prisma, TradePair, TradingBot } from '@prisma/client';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import {
  BotConfig,
  BotExecutionResult,
  BotSetupOptions,
  DEFAULT_BOT_CONFIG,
  TradingBotWithConfig,
} from './bot.types';
import { makeTradeDecision, selectRandomPair, shuffleAndSelect, randomDelay } from './bot.strategy';
import { getMarketSnapshot } from '../marketplace/order/market.order.service';
import { listTradePairs } from '../marketplace/pair/trade.pair.service';
import { runWithBotContext } from './bot.context';
import {
  selectGoalForBot,
  generatePlan,
  setGoalForBot,
  clearGoalForBot,
  ExecutionPlan,
} from './bot.goal';
import { executeArbitrage } from './bot.arbitrage-executor';

/**
 * Random integer between min and max (inclusive)
 */
function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Pick random strategy based on distribution
 */
function pickStrategy(distribution?: { [K in BotStrategy]?: number }): BotStrategy {
  const strategies: BotStrategy[] = [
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
      return strategy as BotStrategy;
    }
  }

  return 'RANDOM_TRADER';
}

/**
 * Create a single bot user with wallet and role
 */
async function createBotUser(index: number, usdBalance: number): Promise<string> {
  const botId = `bot_${uuidv4()}`;

  const result = await prisma.$transaction(async tx => {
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
        usdBalance: new Prisma.Decimal(usdBalance),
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
export async function setupTradingBots(options: BotSetupOptions): Promise<{ created: number }> {
  try {
    logger.info('bot.setup.start', { options });

    const existingBots = await prisma.tradingBot.count();
    if (existingBots > 0) {
      throw new HttpError(400, 'Bots already exist. Delete existing bots first.');
    }

    const createdBots: string[] = [];

    for (let i = 1; i <= options.count; i++) {
      const usdBalance = randomInt(options.usdBalanceRange[0], options.usdBalanceRange[1]);
      const userId = await createBotUser(i, usdBalance);

      const strategy = pickStrategy(options.strategyDistribution);

      await prisma.tradingBot.create({
        data: {
          userId,
          strategy,
          isActive: true,
          config: DEFAULT_BOT_CONFIG as unknown as Prisma.JsonObject,
        },
      });

      createdBots.push(userId);
      logger.debug('bot.created', { index: i, userId, strategy });
    }

    logger.info('bot.setup.complete', { created: createdBots.length });
    return { created: createdBots.length };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    logger.error('bot.setup.error', { error });
    throw prismaProblems(error, 'TradingBot');
  }
}

/**
 * Seed bot inventories with items
 */
export async function seedBotInventories(): Promise<{ seeded: number }> {
  try {
    logger.info('bot.seedInventory.start');

    // Get all items
    const items = await prisma.item.findMany({
      where: { status: 'ACTIVE' },
      select: { id: true, name: true },
    });

    if (items.length === 0) {
      logger.warn('bot.seedInventory.noItems');
      return { seeded: 0 };
    }

    // Get all bots
    const bots = await prisma.tradingBot.findMany({
      where: { isActive: true },
      include: { user: true },
    });

    let seededCount = 0;

    for (const bot of bots) {
      // Each bot gets 2-5 random items
      const selectedItems = shuffleAndSelect(items, 0.2, 0.5);

      for (const item of selectedItems) {
        const quantity = randomInt(5, 50);

        // Upsert to handle existing records
        await prisma.userItem.upsert({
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

    logger.info('bot.seedInventory.complete', { seeded: seededCount });
    return { seeded: seededCount };
  } catch (error) {
    logger.error('bot.seedInventory.error', { error });
    throw prismaProblems(error, 'UserItem');
  }
}

/**
 * Get all active trading bots
 */
export async function getActiveBots(): Promise<TradingBotWithConfig[]> {
  const bots = await prisma.tradingBot.findMany({
    where: { isActive: true },
  });

  return bots.map(bot => ({
    ...bot,
    config: (bot.config as unknown as BotConfig) ?? DEFAULT_BOT_CONFIG,
  }));
}

/**
 * Get all trading bots (admin)
 */
export async function listBots(): Promise<TradingBot[]> {
  return prisma.tradingBot.findMany({
    orderBy: { createdAt: 'desc' },
  });
}

/**
 * Toggle bot active status
 */
export async function toggleBot(botId: string): Promise<TradingBot> {
  const bot = await prisma.tradingBot.findUnique({ where: { id: botId } });
  if (!bot) {
    throw new HttpError(404, 'Bot not found');
  }

  return prisma.tradingBot.update({
    where: { id: botId },
    data: { isActive: !bot.isActive },
  });
}

/**
 * Delete all bots
 */
export async function deleteAllBots(): Promise<{ deleted: number }> {
  try {
    logger.info('bot.deleteAll.start');

    // Get all bot user IDs
    const bots = await prisma.tradingBot.findMany({
      select: { userId: true },
    });

    const userIds = bots.map(b => b.userId);

    // Delete in order: TradingBot -> User (cascades wallet, items, etc.)
    await prisma.tradingBot.deleteMany();
    await prisma.user.deleteMany({
      where: { id: { in: userIds } },
    });

    logger.info('bot.deleteAll.complete', { deleted: userIds.length });
    return { deleted: userIds.length };
  } catch (error) {
    logger.error('bot.deleteAll.error', { error });
    throw prismaProblems(error, 'TradingBot');
  }
}

/**
 * Execute a single bot trade
 */
export async function executeBotTrade(bot: TradingBotWithConfig): Promise<BotExecutionResult> {
  try {
    // V2: ARBITRAGEUR bots try cross-pair arbitrage first
    if (bot.strategy === 'ARBITRAGEUR') {
      const arbResult = await executeArbitrage(bot);
      if (arbResult.success && arbResult.buyOrderId) {
        logger.info('bot.arbitrage.executed', {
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
    const pairsResult = await listTradePairs();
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
    const pair = selectRandomPair(pairs);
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
    const snapshotResult = await getMarketSnapshot(pair.id);
    const pairWithSnapshot = { ...pair, snapshot: snapshotResult };

    // Check bot resources
    const wallet = await prisma.wallet.findUnique({ where: { userId: bot.userId } });
    const hasUsd = wallet ? Number(wallet.usdBalance) > bot.config.minUsdBalance : false;

    const userItem = await prisma.userItem.findFirst({
      where: {
        userId: bot.userId,
        itemId: pair.baseItemId,
        quantity: { gte: bot.config.minQuantity },
      },
    });
    const hasItems = !!userItem;

    // Make trading decision
    const decision = makeTradeDecision(
      bot.strategy,
      pairWithSnapshot,
      bot.config,
      hasItems,
      hasUsd,
    );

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
    await runWithBotContext(bot.userId, async () => {
      // Import dynamically to avoid circular dependency
      const { marketBuy, marketSell, createMarketOrder } = await import(
        '../marketplace/order/market.order.service'
      );

      if (decision.type === 'MARKET') {
        if (decision.action === 'BUY') {
          await marketBuy({
            userId: bot.userId,
            tradePairId: decision.tradePairId,
            quantity: decision.quantity,
          });
        } else {
          await marketSell({
            userId: bot.userId,
            tradePairId: decision.tradePairId,
            quantity: decision.quantity,
          });
        }
      } else {
        // LIMIT order
        await createMarketOrder({
          userId: bot.userId,
          tradePairId: decision.tradePairId,
          side: decision.action,
          type: 'LIMIT',
          price: decision.price!,
          quantity: decision.quantity,
        });
      }
    });

    // Update bot stats
    await prisma.tradingBot.update({
      where: { id: bot.id },
      data: {
        lastTradeAt: new Date(),
        tradeCount: { increment: 1 },
      },
    });

    logger.info('bot.trade.executed', {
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
  } catch (error: any) {
    logger.error('bot.trade.error', { botId: bot.id, error: error.message });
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
export async function runAllBotTrades(): Promise<BotExecutionResult[]> {
  const activeBots = await getActiveBots();

  if (activeBots.length === 0) {
    logger.info('bot.runAll.noBots');
    return [];
  }

  // Select 30-50% of bots to trade
  const selectedBots = shuffleAndSelect(activeBots, 0.3, 0.5);
  logger.info('bot.runAll.start', { total: activeBots.length, selected: selectedBots.length });

  const results: BotExecutionResult[] = [];

  for (const bot of selectedBots) {
    const result = await executeBotTrade(bot);
    results.push(result);

    // Random delay between trades (500ms - 3s)
    await randomDelay(500, 3000);
  }

  const successful = results.filter(r => r.success && r.action !== 'SKIP').length;
  logger.info('bot.runAll.complete', { total: results.length, successful });

  return results;
}
