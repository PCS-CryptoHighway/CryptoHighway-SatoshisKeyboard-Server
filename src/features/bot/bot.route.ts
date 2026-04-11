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

/**
 * @openapi
 * /admin/bots/setup:
 *   post:
 *     summary: Botları kur (Admin)
 *     tags: [Bot]
 *     responses:
 *       201:
 *         description: Botlar kuruldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
// Setup bots with memoryCores and items
router.post('/setup', setupBotsHandler);

/**
 * @openapi
 * /admin/bots:
 *   get:
 *     summary: Botları listele (Admin)
 *     tags: [Bot]
 *     responses:
 *       200:
 *         description: Bot listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   delete:
 *     summary: Tüm botları sil (Admin)
 *     tags: [Bot]
 *     responses:
 *       200:
 *         description: Botlar silindi
 */
// List all bots
router.get('/', listBotsHandler);

/**
 * @openapi
 * /admin/bots/{id}/toggle:
 *   post:
 *     summary: Bot durumunu değiştir (Admin)
 *     tags: [Bot]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Bot durumu değiştirildi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
// Toggle bot active status
router.post('/:id/toggle', toggleBotHandler);

/**
 * @openapi
 * /admin/bots/run-all:
 *   post:
 *     summary: Tüm botları çalıştır (Admin)
 *     tags: [Bot]
 *     responses:
 *       200:
 *         description: Botlar çalıştırıldı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
// Manually trigger all bots
router.post('/run-all', runAllBotsHandler);

/**
 * @openapi
 * /admin/bots/seed-inventory:
 *   post:
 *     summary: Bot envanterlerini seed et (Admin)
 *     tags: [Bot]
 *     responses:
 *       200:
 *         description: Envanter seed edildi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
// Seed bot inventories
router.post('/seed-inventory', seedInventoryHandler);

/**
 * @openapi
 * /admin/bots/update-supply:
 *   post:
 *     summary: Arz istatistiklerini güncelle (Admin)
 *     tags: [Bot]
 *     responses:
 *       200:
 *         description: Arz güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
// Update supply stats
router.post('/update-supply', updateSupplyHandler);

// Delete all bots
router.delete('/', deleteBotsHandler);

export default router;
