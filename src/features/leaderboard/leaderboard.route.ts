import { Router } from 'express';
import { getLeaderboardHandler } from './leaderboard.controller';
import { validator } from '../../core/middlewares/validator';
import { listItemRequestSchema } from '../../core/types/schema';

import {
  createRewardConfigHandler,
  getRewardConfigHandler,
  getAllRewardConfigsHandler,
  manualDistributionHandler,
  updateRewardConfigHandler,
} from './reward/leaderboard.reward.controller';
import { requirePermission } from '../../core/middlewares/permission';
import {
  createRewardConfigSchema,
  updateRewardConfigSchema,
  manualDistributionSchema,
} from './reward/leaderboard.reward.schema';

const router = Router();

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
router.post(
  '/rewards/config',
  requirePermission('leaderboard/UPDATE', ['ADMIN']),
  validator(createRewardConfigSchema),
  createRewardConfigHandler,
);

router.get(
  '/rewards/config',
  requirePermission('leaderboard/READ', ['ADMIN']),
  getRewardConfigHandler,
);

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
router.get(
  '/rewards/configs',
  requirePermission('leaderboard/READ', ['ADMIN']),
  getAllRewardConfigsHandler,
);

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
router.put(
  '/rewards/config/:id',
  requirePermission('leaderboard/UPDATE', ['ADMIN']),
  validator(updateRewardConfigSchema),
  updateRewardConfigHandler,
);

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
router.post(
  '/rewards/distribute-manual',
  requirePermission('leaderboard/UPDATE', ['ADMIN']),
  validator(manualDistributionSchema),
  manualDistributionHandler,
);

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
router.get('/:title', validator(listItemRequestSchema), getLeaderboardHandler);

export default router;
