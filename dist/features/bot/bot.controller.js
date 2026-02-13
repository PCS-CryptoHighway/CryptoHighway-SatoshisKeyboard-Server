"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.setupBotsHandler = setupBotsHandler;
exports.listBotsHandler = listBotsHandler;
exports.toggleBotHandler = toggleBotHandler;
exports.runAllBotsHandler = runAllBotsHandler;
exports.deleteBotsHandler = deleteBotsHandler;
exports.seedInventoryHandler = seedInventoryHandler;
exports.updateSupplyHandler = updateSupplyHandler;
const bot_service_1 = require("./bot.service");
const bot_queue_1 = require("./bot.queue");
const update_item_supply_job_1 = require("../../jobs/update-item-supply.job");
/**
 * POST /admin/bots/setup
 * Initialize bot users with wallets and items
 */
async function setupBotsHandler(req, res, next) {
    try {
        const { count = 50, minUsd = 5000, maxUsd = 50000 } = req.body;
        const result = await (0, bot_service_1.setupTradingBots)({
            count,
            usdBalanceRange: [minUsd, maxUsd],
            strategyDistribution: {
                MARKET_MAKER: 30,
                RANDOM_TRADER: 50,
                TREND_FOLLOWER: 20,
            },
        });
        // Seed inventories
        await (0, bot_service_1.seedBotInventories)();
        res.status(201).json({
            success: true,
            message: `Created ${result.created} trading bots`,
            data: result,
        });
    }
    catch (error) {
        next(error);
    }
}
/**
 * GET /admin/bots
 * List all bots
 */
async function listBotsHandler(req, res, next) {
    try {
        const bots = await (0, bot_service_1.listBots)();
        res.json({ data: bots });
    }
    catch (error) {
        next(error);
    }
}
/**
 * POST /admin/bots/:id/toggle
 * Toggle bot active status
 */
async function toggleBotHandler(req, res, next) {
    try {
        const { id } = req.params;
        const bot = await (0, bot_service_1.toggleBot)(id);
        res.json({ data: bot });
    }
    catch (error) {
        next(error);
    }
}
/**
 * POST /admin/bots/run-all
 * Manually trigger all bots to trade
 */
async function runAllBotsHandler(req, res, next) {
    try {
        const { async: isAsync = true } = req.body ?? {};
        if (isAsync) {
            // Queue for background execution
            await (0, bot_queue_1.enqueueBotExecution)({ type: 'RUN_ALL_BOTS' });
            res.json({ success: true, message: 'Bot execution queued' });
        }
        else {
            // Run synchronously (for testing)
            const results = await (0, bot_service_1.runAllBotTrades)();
            res.json({
                success: true,
                message: `Executed ${results.length} bot trades`,
                data: results,
            });
        }
    }
    catch (error) {
        next(error);
    }
}
/**
 * DELETE /admin/bots
 * Delete all bots
 */
async function deleteBotsHandler(req, res, next) {
    try {
        const result = await (0, bot_service_1.deleteAllBots)();
        res.json({
            success: true,
            message: `Deleted ${result.deleted} bots`,
            data: result,
        });
    }
    catch (error) {
        next(error);
    }
}
/**
 * POST /admin/bots/seed-inventory
 * Add items to bot inventories
 */
async function seedInventoryHandler(req, res, next) {
    try {
        const result = await (0, bot_service_1.seedBotInventories)();
        res.json({
            success: true,
            message: `Seeded ${result.seeded} items to bots`,
            data: result,
        });
    }
    catch (error) {
        next(error);
    }
}
/**
 * POST /admin/bots/update-supply
 * Manually update item supply stats
 */
async function updateSupplyHandler(req, res, next) {
    try {
        const result = await (0, update_item_supply_job_1.updateItemSupply)(true);
        res.json({
            success: true,
            message: `Updated supply stats for ${result.updated} items`,
            data: result,
        });
    }
    catch (error) {
        next(error);
    }
}
//# sourceMappingURL=bot.controller.js.map