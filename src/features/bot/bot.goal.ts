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

import prisma from '../../core/config/db';
import { TechNetworkStatus, TradingBot, Prisma } from '@prisma/client';
import { getFairValue } from './bot.fair-values';
import { findArbitrageOpportunities } from './bot.arbitrage';
import logger from '../../core/config/logger';

export type GoalAction = 'ACQUIRE' | 'LIQUIDATE';
export type GoalStep = 'NEED_GOLD' | 'NEED_USD' | 'READY' | 'EXECUTING' | 'COMPLETE';

export interface ExecutionStep {
  action: 'BUY' | 'SELL';
  techNetworkId: string;
  pairName: string;
  quantity: number;
  maxPrice?: number;
  minPrice?: number;
  quoteAsset: 'P1X' | 'ITEM';
}

export interface ExecutionPlan {
  steps: ExecutionStep[];
  currentStepIndex: number;
  targetItemId: string;
  targetQuantity: number;
  createdAt: string;
}

/**
 * Select a new goal for a bot based on its resources and market conditions
 */
export async function selectGoalForBot(bot: TradingBot): Promise<{
  targetItemId: string;
  targetAction: GoalAction;
  targetQuantity: number;
} | null> {
  try {
    // Get bot's current inventory
    const userItems = await prisma.userItem.findMany({
      where: { userId: bot.userId, quantity: { gt: 0 } },
      include: { item: true },
    });

    const memoryCore = await prisma.memoryCore.findUnique({
      where: { userId: bot.userId },
      include: { poolBalances: true },
    });

    const p1xBalance = memoryCore
      ? memoryCore.poolBalances.reduce((sum, pb) => sum + Number(pb.p1xBalance), 0)
      : 0;

    // Get tradeable items
    const techNetworks = await prisma.techNetwork.findMany({
      where: { status: TechNetworkStatus.ACTIVE },
      include: { baseItem: true },
    });

    const tradeableItemIds = [...new Set(techNetworks.map(p => p.baseItemId))];

    // Check for arbitrage opportunities first
    const arbitrageOps = await findArbitrageOpportunities();
    if (arbitrageOps.length > 0 && bot.strategy === 'ARBITRAGEUR') {
      // Target the item with best arbitrage opportunity
      const bestOp = arbitrageOps[0];
      const targetItem = techNetworks.find(
        p => p.baseItem.name.toLowerCase().replace(/\s+/g, '') === bestOp.itemName,
      );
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
        const fairValue = getFairValue(itemName);
        if (!fairValue) continue;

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
      if (userItem.quantity < 1) continue;

      const itemName = userItem.item.name.toLowerCase().replace(/\s+/g, '');
      const fairValue = getFairValue(itemName);
      if (!fairValue) continue;

      const pair = techNetworks.find(p => p.baseItemId === userItem.itemId && p.quoteAsset === 'P1X');
      if (!pair) continue;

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
  } catch (error) {
    logger.error('bot.goal.selectError', { botId: bot.id, error });
    return null;
  }
}

/**
 * Generate an execution plan for a goal
 */
export async function generatePlan(
  bot: TradingBot,
  targetItemId: string,
  targetAction: GoalAction,
  targetQuantity: number,
): Promise<ExecutionPlan | null> {
  try {
    const steps: ExecutionStep[] = [];

    // Get all relevant pairs for this item
    const pairs = await prisma.techNetwork.findMany({
      where: {
        baseItemId: targetItemId,
        status: TechNetworkStatus.ACTIVE,
      },
      include: { baseItem: true, quoteItem: true },
    });

    if (pairs.length === 0) {
      logger.warn('bot.plan.noPairs', { botId: bot.id, targetItemId });
      return null;
    }

    // Get bot resources
    const memoryCore = await prisma.memoryCore.findUnique({
      where: { userId: bot.userId },
      include: { poolBalances: true },
    });
    const p1xBalance = memoryCore
      ? memoryCore.poolBalances.reduce((sum, pb) => sum + Number(pb.p1xBalance), 0)
      : 0;

    const goldItem = await prisma.item.findFirst({
      where: { name: { contains: 'Gold', mode: 'insensitive' } },
    });

    const userGold = goldItem
      ? await prisma.userItem.findFirst({
          where: { userId: bot.userId, itemId: goldItem.id },
        })
      : null;
    const goldBalance = userGold?.quantity ?? 0;

    if (targetAction === 'ACQUIRE') {
      // Find best pair to buy from
      const usdPair = pairs.find(p => p.quoteAsset === 'P1X');
      const goldPair = pairs.find(
        p => p.quoteAsset === 'ITEM' && p.quoteItem?.name.toLowerCase() === 'gold',
      );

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
      } else if (goldPair && goldBalance > 0) {
        // If no USD, check if we need to get Gold first
        const goldPrice = goldPair.lastPrice ? Number(goldPair.lastPrice) : 1;
        const goldNeeded = goldPrice * targetQuantity;

        if (goldBalance < goldNeeded && goldItem) {
          // Need to buy Gold first
          const goldUsdPair = await prisma.techNetwork.findFirst({
            where: {
              baseItemId: goldItem.id,
              quoteAsset: 'P1X',
              status: TechNetworkStatus.ACTIVE,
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
    } else {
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
  } catch (error) {
    logger.error('bot.plan.generateError', { botId: bot.id, error });
    return null;
  }
}

/**
 * Update bot with new goal and plan
 */
export async function setGoalForBot(
  botId: string,
  targetItemId: string,
  targetAction: GoalAction,
  targetQuantity: number,
  plan: ExecutionPlan,
): Promise<void> {
  await prisma.tradingBot.update({
    where: { id: botId },
    data: {
      targetItemId,
      targetAction,
      targetQuantity,
      currentStep: 'READY',
      planJson: plan as any,
      lastGoalAt: new Date(),
    },
  });

  logger.info('bot.goal.set', { botId, targetItemId, targetAction, targetQuantity });
}

/**
 * Clear bot goal after completion
 */
export async function clearGoalForBot(botId: string): Promise<void> {
  await prisma.tradingBot.update({
    where: { id: botId },
    data: {
      targetItemId: null,
      targetAction: null,
      targetQuantity: null,
      currentStep: null,
      planJson: Prisma.DbNull,
    },
  });

  logger.info('bot.goal.cleared', { botId });
}
