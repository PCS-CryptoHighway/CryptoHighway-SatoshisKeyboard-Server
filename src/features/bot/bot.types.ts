import { BotStrategy, TradingBot } from '@prisma/client';

/**
 * Bot configuration for trading behavior
 */
export interface BotConfig {
  /** Minimum quantity per order */
  minQuantity: number;
  /** Maximum quantity per order */
  maxQuantity: number;
  /** Minimum USD balance to keep */
  minUsdBalance: number;
  /** Price deviation percentage for limit orders (e.g., 0.05 = 5%) */
  priceDeviation: number;
  /** Probability of placing market vs limit order (0-1) */
  marketOrderProbability: number;
}

/**
 * Default bot configuration
 */
export const DEFAULT_BOT_CONFIG: BotConfig = {
  minQuantity: 1,
  maxQuantity: 10,
  minUsdBalance: 100,
  priceDeviation: 0.05, // 5%
  marketOrderProbability: 0.3, // 30% market, 70% limit
};

/**
 * Trade decision made by bot strategy
 */
export interface TradeDecision {
  action: 'BUY' | 'SELL' | 'SKIP';
  type: 'MARKET' | 'LIMIT';
  quantity: number;
  price?: string; // For LIMIT orders
  techNetworkId: string;
}

/**
 * Bot with parsed config
 */
export interface TradingBotWithConfig extends Omit<TradingBot, 'config'> {
  config: BotConfig;
}

/**
 * Bot execution result
 */
export interface BotExecutionResult {
  botId: string;
  userId: string;
  success: boolean;
  action?: 'BUY' | 'SELL' | 'SKIP';
  quantity?: number;
  techNetworkId?: string;
  orderId?: string; // V2: For tracking arbitrage orders
  error?: string;
}

/**
 * Bot setup options
 */
export interface BotSetupOptions {
  /** Number of bots to create */
  count: number;
  /** USD balance range [min, max] */
  p1xBalanceRange: [number, number];
  /** Strategy distribution */
  strategyDistribution?: {
    [K in BotStrategy]?: number; // percentage (0-100)
  };
}

export { BotStrategy };
