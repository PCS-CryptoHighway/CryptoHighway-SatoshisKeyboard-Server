"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const bot_controller_1 = require("./bot.controller");
const permission_1 = require("../../core/middlewares/permission");
const router = (0, express_1.Router)();
// All bot routes require admin access
router.use((0, permission_1.requirePermission)('bot/ADMIN', ['ADMIN']));
// Setup bots with wallets and items
router.post('/setup', bot_controller_1.setupBotsHandler);
// List all bots
router.get('/', bot_controller_1.listBotsHandler);
// Toggle bot active status
router.post('/:id/toggle', bot_controller_1.toggleBotHandler);
// Manually trigger all bots
router.post('/run-all', bot_controller_1.runAllBotsHandler);
// Seed bot inventories
router.post('/seed-inventory', bot_controller_1.seedInventoryHandler);
// Update supply stats
router.post('/update-supply', bot_controller_1.updateSupplyHandler);
// Delete all bots
router.delete('/', bot_controller_1.deleteBotsHandler);
exports.default = router;
//# sourceMappingURL=bot.route.js.map