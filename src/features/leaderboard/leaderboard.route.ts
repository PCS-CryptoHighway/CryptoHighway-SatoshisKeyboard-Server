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
  listDistributionsHandler,
  getRewardPreviewHandler,
} from './reward/leaderboard.reward.controller';
import { requirePermission } from '../../core/middlewares/permission';
import {
  createRewardConfigSchema,
  updateRewardConfigSchema,
  manualDistributionSchema,
  listDistributionsSchema,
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
router.get(
  '/rewards/distributions',
  requirePermission('leaderboard/READ', ['ADMIN']),
  validator(listDistributionsSchema),
  listDistributionsHandler,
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
/**
 * @openapi
 * /leaderboards/rewards/preview:
 *   get:
 *     summary: Bu tahtada ne kazanılır — OYUNCUYA AÇIK önizleme
 *     tags: [Leaderboard]
 *     parameters:
 *       - in: query
 *         name: leaderboardId
 *         required: true
 *         schema: { type: string }
 *       - in: query
 *         name: periodType
 *         required: true
 *         schema: { type: string, enum: [DAILY, WEEKLY, MONTHLY] }
 *     responses:
 *       200:
 *         description: Kademe listesi (konfigürasyon yoksa `active:false` + boş liste)
 */
// 🥇 OYUNCUYA AÇIK — *"ne ödül alacaklarını bile bilmiyorlar"* (2026-08-31).
//
// ⚠ SIRA ÖNEMLİ VE SESSİZ BİR TUZAK: bu satır aşağıdaki `/:title`
// catch-all'ından SONRA gelseydi Express `rewards` kelimesini bir tahta ADI
// sanar ve önizleme ucuna **hiçbir istek ulaşmazdı** — 404 bile değil, yanlış
// handler. Rota sırası bir üslup değil bir DAVRANIŞTIR.
router.get('/rewards/preview', getRewardPreviewHandler);

// Public Leaderboard Access
router.get('/:title', validator(listItemRequestSchema), getLeaderboardHandler);

export default router;
