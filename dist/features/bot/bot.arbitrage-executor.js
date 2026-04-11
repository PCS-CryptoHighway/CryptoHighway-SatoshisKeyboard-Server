"use strict";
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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.executeArbitrage = executeArbitrage;
exports.isWorthExecuting = isWorthExecuting;
const db_1 = __importDefault(require("../../core/config/db"));
const logger_1 = __importDefault(require("../../core/config/logger"));
const bot_arbitrage_1 = require("./bot.arbitrage");
const market_deployment_service_1 = require("../marketplace/deployment/market.deployment.service");
/**
 * Execute arbitrage opportunity for a bot
 */
async function executeArbitrage(bot) {
    try {
        // Find opportunities
        const opportunities = await (0, bot_arbitrage_1.findArbitrageOpportunities)();
        if (opportunities.length === 0) {
            return { success: false, opportunity: null, error: 'No arbitrage opportunities found' };
        }
        // Take the best opportunity
        const opp = opportunities[0];
        // Check if bot has resources for this trade
        const wallet = await db_1.default.wallet.findUnique({
            where: { userId: bot.userId },
            include: { poolBalances: true },
        });
        const p1xBalance = wallet
            ? wallet.poolBalances.reduce((sum, pb) => sum + Number(pb.p1xBalance), 0)
            : 0;
        // Get the buy pair details
        const buyPair = await db_1.default.techNetwork.findUnique({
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
        logger_1.default.info('arbitrage.executing', {
            botId: bot.id,
            opportunity: opp.itemName,
            buyWith: opp.buyWith,
            profitPercent: (opp.profitPercent * 100).toFixed(2) + '%',
        });
        const buyResult = await (0, market_deployment_service_1.createMarketDeployment)({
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
            const userItem = await db_1.default.userItem.findFirst({
                where: {
                    userId: bot.userId,
                    itemId: buyPair.baseItemId,
                    quantity: { gte: 1 },
                },
            });
            if (userItem && userItem.quantity >= quantity) {
                const sellResult = await (0, market_deployment_service_1.createMarketDeployment)({
                    userId: bot.userId,
                    techNetworkId: opp.sellPairId,
                    side: 'SELL',
                    type: 'MARKET',
                    quantity: Math.min(quantity, userItem.quantity),
                });
                if (sellResult.data) {
                    logger_1.default.info('arbitrage.complete', {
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
    }
    catch (error) {
        logger_1.default.error('arbitrage.error', { botId: bot.id, error });
        return { success: false, opportunity: null, error: String(error) };
    }
}
/**
 * Check if arbitrage is worth executing (profit > fees)
 */
function isWorthExecuting(opportunity) {
    // Minimum 5% profit to cover any fees/slippage
    return opportunity.profitPercent >= 0.05;
}
//# sourceMappingURL=bot.arbitrage-executor.js.map