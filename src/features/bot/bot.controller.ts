import { Request, Response, NextFunction } from 'express';
import {
  setupTradingBots,
  seedBotInventories,
  listBots,
  toggleBot,
  deleteAllBots,
  runAllBotTrades,
} from './bot.service';
import { enqueueBotExecution } from './bot.queue';
import logger from '../../core/config/logger';
import { updateItemSupply } from '../../jobs/update-item-supply.job';

/**
 * POST /admin/bots/setup
 * Initialize bot users with memoryCores and items
 */
export async function setupBotsHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const { count = 50, minUsd = 5000, maxUsd = 50000 } = req.body;

    const result = await setupTradingBots({
      count,
      p1xBalanceRange: [minUsd, maxUsd],
      strategyDistribution: {
        MARKET_MAKER: 30,
        RANDOM_TRADER: 50,
        TREND_FOLLOWER: 20,
      },
    });

    // Seed inventories
    await seedBotInventories();

    res.status(201).json({
      success: true,
      message: `Created ${result.created} trading bots`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /admin/bots
 * List all bots
 */
export async function listBotsHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const bots = await listBots();
    res.json({ data: bots });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /admin/bots/:id/toggle
 * Toggle bot active status
 */
export async function toggleBotHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const bot = await toggleBot(id);
    res.json({ data: bot });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /admin/bots/run-all
 * Manually trigger all bots to trade
 */
export async function runAllBotsHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const { async: isAsync = true } = req.body ?? {};

    if (isAsync) {
      // Queue for background execution
      await enqueueBotExecution({ type: 'RUN_ALL_BOTS' });
      res.json({ success: true, message: 'Bot execution queued' });
    } else {
      // Run synchronously (for testing)
      const results = await runAllBotTrades();
      res.json({
        success: true,
        message: `Executed ${results.length} bot trades`,
        data: results,
      });
    }
  } catch (error) {
    next(error);
  }
}

/**
 * DELETE /admin/bots
 * Delete all bots
 */
export async function deleteBotsHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await deleteAllBots();
    res.json({
      success: true,
      message: `Deleted ${result.deleted} bots`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /admin/bots/seed-inventory
 * Add items to bot inventories
 */
export async function seedInventoryHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await seedBotInventories();
    res.json({
      success: true,
      message: `Seeded ${result.seeded} items to bots`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /admin/bots/update-supply
 * Manually update item supply stats
 */
export async function updateSupplyHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await updateItemSupply(true);
    res.json({
      success: true,
      message: `Updated supply stats for ${result.updated} items`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
