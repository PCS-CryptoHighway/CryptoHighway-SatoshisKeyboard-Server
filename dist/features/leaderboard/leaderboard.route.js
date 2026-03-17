"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const leaderboard_controller_1 = require("./leaderboard.controller");
const validator_1 = require("../../core/middlewares/validator");
const schema_1 = require("../../core/types/schema");
const leaderboard_reward_controller_1 = require("./reward/leaderboard.reward.controller");
const permission_1 = require("../../core/middlewares/permission");
const leaderboard_reward_schema_1 = require("./reward/leaderboard.reward.schema");
const router = (0, express_1.Router)();
// --- Reward Config (Admin Only) ---
/**
 * @openapi
 * /leaderboards/rewards/config:
 *   post:
 *     summary: Liderlik tablosu ödül konfigürasyonu oluştur (Admin)
 *     tags: [Leaderboard]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [leaderboardTitle, rewards]
 *             properties:
 *               leaderboardTitle:
 *                 type: string
 *               rewards:
 *                 type: array
 *                 items:
 *                   type: object
 *     responses:
 *       201:
 *         description: Konfigürasyon oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Ödül konfigürasyonu getir (Admin)
 *     tags: [Leaderboard]
 *     responses:
 *       200:
 *         description: Ödül konfigürasyonu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/rewards/config', (0, permission_1.requirePermission)('leaderboard/UPDATE', ['ADMIN']), (0, validator_1.validator)(leaderboard_reward_schema_1.createRewardConfigSchema), leaderboard_reward_controller_1.createRewardConfigHandler);
router.get('/rewards/config', (0, permission_1.requirePermission)('leaderboard/READ', ['ADMIN']), leaderboard_reward_controller_1.getRewardConfigHandler);
/**
 * @openapi
 * /leaderboards/rewards/configs:
 *   get:
 *     summary: Tüm ödül konfigürasyonlarını listele (Admin)
 *     tags: [Leaderboard]
 *     parameters:
 *       - in: query
 *         name: leaderboardId
 *         required: false
 *         schema:
 *           type: string
 *       - in: query
 *         name: isActive
 *         required: false
 *         schema:
 *           type: boolean
 *     responses:
 *       200:
 *         description: Konfigürasyon listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/rewards/configs', (0, permission_1.requirePermission)('leaderboard/READ', ['ADMIN']), leaderboard_reward_controller_1.getAllRewardConfigsHandler);
/**
 * @openapi
 * /leaderboards/rewards/config/{id}:
 *   put:
 *     summary: Ödül konfigürasyonu güncelle (Admin)
 *     tags: [Leaderboard]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               rewards:
 *                 type: array
 *                 items:
 *                   type: object
 *     responses:
 *       200:
 *         description: Güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.put('/rewards/config/:id', (0, permission_1.requirePermission)('leaderboard/UPDATE', ['ADMIN']), (0, validator_1.validator)(leaderboard_reward_schema_1.updateRewardConfigSchema), leaderboard_reward_controller_1.updateRewardConfigHandler);
/**
 * @openapi
 * /leaderboards/rewards/distribute-manual:
 *   post:
 *     summary: Manuel ödül dağıtımı (Admin)
 *     tags: [Leaderboard]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [leaderboardTitle]
 *             properties:
 *               leaderboardTitle:
 *                 type: string
 *     responses:
 *       200:
 *         description: Dağıtım tamamlandı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/rewards/distribute-manual', (0, permission_1.requirePermission)('leaderboard/UPDATE', ['ADMIN']), (0, validator_1.validator)(leaderboard_reward_schema_1.manualDistributionSchema), leaderboard_reward_controller_1.manualDistributionHandler);
/**
 * @openapi
 * /leaderboards/rewards/distributions:
 *   get:
 *     summary: Liderlik tablosu ödül dağıtım kayıtlarını listele (Admin)
 *     tags: [Leaderboard]
 *     parameters:
 *       - in: query
 *         name: leaderboardId
 *         required: false
 *         schema:
 *           type: string
 *       - in: query
 *         name: periodType
 *         required: false
 *         schema:
 *           type: string
 *           enum: [DAILY, WEEKLY, MONTHLY, ALL_TIME]
 *       - in: query
 *         name: from
 *         required: false
 *         schema:
 *           type: string
 *           format: date-time
 *       - in: query
 *         name: to
 *         required: false
 *         schema:
 *           type: string
 *           format: date-time
 *     responses:
 *       200:
 *         description: Dağıtım kayıtları
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/rewards/distributions', (0, permission_1.requirePermission)('leaderboard/READ', ['ADMIN']), (0, validator_1.validator)(leaderboard_reward_schema_1.listDistributionsSchema), leaderboard_reward_controller_1.listDistributionsHandler);
/**
 * @openapi
 * /leaderboards/{title}:
 *   get:
 *     summary: Liderlik tablosunu getir
 *     tags: [Leaderboard]
 *     parameters:
 *       - in: path
 *         name: title
 *         required: true
 *         schema:
 *           type: string
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *     responses:
 *       200:
 *         description: Liderlik tablosu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
// Public Leaderboard Access
router.get('/:title', (0, validator_1.validator)(schema_1.listItemRequestSchema), leaderboard_controller_1.getLeaderboardHandler);
exports.default = router;
//# sourceMappingURL=leaderboard.route.js.map