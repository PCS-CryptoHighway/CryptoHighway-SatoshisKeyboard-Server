"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const bot_controller_1 = require("./bot.controller");
const permission_1 = require("../../core/middlewares/permission");
const router = (0, express_1.Router)();
// All bot routes require admin access
router.use((0, permission_1.requirePermission)('bot/ADMIN', ['ADMIN']));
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
// Setup bots with wallets and items
router.post('/setup', bot_controller_1.setupBotsHandler);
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
router.get('/', bot_controller_1.listBotsHandler);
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
router.post('/:id/toggle', bot_controller_1.toggleBotHandler);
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
router.post('/run-all', bot_controller_1.runAllBotsHandler);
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
router.post('/seed-inventory', bot_controller_1.seedInventoryHandler);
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
router.post('/update-supply', bot_controller_1.updateSupplyHandler);
// Delete all bots
router.delete('/', bot_controller_1.deleteBotsHandler);
exports.default = router;
//# sourceMappingURL=bot.route.js.map