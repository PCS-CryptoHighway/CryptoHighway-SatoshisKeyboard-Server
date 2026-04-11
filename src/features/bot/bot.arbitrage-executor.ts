/**
 * Arbitrageur Execution Service
 *
 * Phase 3: Full cross-pair arbitrage execution.
 * Detects price inconsistencies and executes multi-step trades to profit.
 *
 * Example:
 * - SpeedMaster/USD = $10,000
 * - SpeedMaster/Gold = 2 Gold
 * - Gold/USD = $10,000
 * → 2 Gold = $20,000 > $10,000 → Buy with USD, sell for Gold → Profit!
 */

import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { findArbitrageOpportunities, ArbitrageOpportunity } from './bot.arbitrage';
import { createMarketDeployment } from '../marketplace/deployment/market.deployment.service';
import { TradingBotWithConfig } from './bot.types';

export interface ArbitrageResult {
  success: boolean;
  opportunity: ArbitrageOpportunity | null;
  buyOrderId?: string;
  sellOrderId?: string;
  profitEstimate?: number;
  error?: string;
}

/**
 * Execute arbitrage opportunity for a bot
 */
export async function executeArbitrage(bot: TradingBotWithConfig): Promise<ArbitrageResult> {
  try {
    // Find opportunities
    const opportunities = await findArbitrageOpportunities();

    if (opportunities.length === 0) {
      return { success: false, opportunity: null, error: 'No arbitrage opportunities found' };
    }

    // Take the best opportunity
    const opp = opportunities[0];

    // Check if bot has resources for this trade
    const memoryCore = await prisma.memoryCore.findUnique({
      where: { userId: bot.userId },
      include: { poolBalances: true },
    });
    const p1xBalance = memoryCore
      ? memoryCore.poolBalances.reduce((sum, pb) => sum + Number(pb.p1xBalance), 0)
      : 0;

    // Get the buy pair details
    const buyPair = await prisma.techNetwork.findUnique({
      where: { id: opp.buyPairId },
      include: { baseItem: true },
    });

    if (!buyPair) {
      return { success: false, opportunity: opp, error: 'Buy pair not found' };
    }

    // Calculate required funds
    const buyPrice = opp.buyPrice;
    const quantity = Math.min(bot.config.maxQuantity, 2); // Limit quantity for safety
    const requiredFunds = buyPrice * quantity * 1.05; // 5% buffer

    if (opp.buyWith === 'P1X' && p1xBalance < requiredFunds) {
      return { success: false, opportunity: opp, error: 'Insufficient USD for arbitrage' };
    }

    // Execute the BUY side
    logger.info('arbitrage.executing', {
      botId: bot.id,
      opportunity: opp.itemName,
      buyWith: opp.buyWith,
      profitPercent: (opp.profitPercent * 100).toFixed(2) + '%',
    });

    const buyResult = await createMarketDeployment({
      userId: bot.userId,
      techNetworkId: opp.buyPairId,
      side: 'BUY',
      type: 'MARKET', // Use market order for immediate execution
      quantity,
    });

    if (!buyResult.data) {
      return { success: false, opportunity: opp, error: 'Buy order failed' };
    }

    // If there's a sell pair, execute the SELL side
    if (opp.sellPairId) {
      // Wait a bit for the buy to settle
      await new Promise(resolve => setTimeout(resolve, 500));

      // Check if we now have the item
      const userItem = await prisma.userItem.findFirst({
        where: {
          userId: bot.userId,
          itemId: buyPair.baseItemId,
          quantity: { gte: 1 },
        },
      });

      if (userItem && userItem.quantity >= quantity) {
        const sellResult = await createMarketDeployment({
          userId: bot.userId,
          techNetworkId: opp.sellPairId,
          side: 'SELL',
          type: 'MARKET',
          quantity: Math.min(quantity, userItem.quantity),
        });

        if (sellResult.data) {
          logger.info('arbitrage.complete', {
            botId: bot.id,
            buyOrderId: buyResult.data.id,
            sellOrderId: sellResult.data.id,
            profitPercent: opp.profitPercent,
          });

          return {
            success: true,
            opportunity: opp,
            buyOrderId: buyResult.data.id,
            sellOrderId: sellResult.data.id,
            profitEstimate: buyPrice * quantity * opp.profitPercent,
          };
        }
      }
    }

    // Partial success (only buy executed)
    return {
      success: true,
      opportunity: opp,
      buyOrderId: buyResult.data.id,
      profitEstimate: 0,
    };
  } catch (error) {
    logger.error('arbitrage.error', { botId: bot.id, error });
    return { success: false, opportunity: null, error: String(error) };
  }
}

/**
 * Check if arbitrage is worth executing (profit > fees)
 */
export function isWorthExecuting(opportunity: ArbitrageOpportunity): boolean {
  // Minimum 5% profit to cover any fees/slippage
  return opportunity.profitPercent >= 0.05;
}
