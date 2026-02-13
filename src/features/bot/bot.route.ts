import { Router } from 'express';
import {
  setupBotsHandler,
  listBotsHandler,
  toggleBotHandler,
  runAllBotsHandler,
  deleteBotsHandler,
  seedInventoryHandler,
  updateSupplyHandler,
} from './bot.controller';
import { requirePermission } from '../../core/middlewares/permission';

const router = Router();

// All bot routes require admin access
router.use(requirePermission('bot/ADMIN', ['ADMIN']));

// Setup bots with wallets and items
router.post('/setup', setupBotsHandler);

// List all bots
router.get('/', listBotsHandler);

// Toggle bot active status
router.post('/:id/toggle', toggleBotHandler);

// Manually trigger all bots
router.post('/run-all', runAllBotsHandler);

// Seed bot inventories
router.post('/seed-inventory', seedInventoryHandler);

// Update supply stats
router.post('/update-supply', updateSupplyHandler);

// Delete all bots
router.delete('/', deleteBotsHandler);

export default router;
