import { Router } from 'express';
import {
  applySignalHandler,
  canExecuteHandler,
  createSignalHandler,
  executeSignalHandler,
  getExecutionLeaderboardHandler,
  getCurrentSignalHandler,
  getProgressHandler,
  ackStreakCeremonyHandler,
  getReactionsHandler,
  getSignalCardsHandler,
  getSignalHistoryHandler,
  getSignalPositionsHandler,
  getStreakLeaderboardHandler,
  reactToSignalHandler,
  updateCurrentSignalHandler,
} from './mission.controller';
import { validator } from '../../core/middlewares/validator';
import {
  createSignalRequestSchema,
  executeSignalRequestSchema,
  getSignalHistoryRequestSchema,
  getSignalReactionsRequestSchema,
  reactToSignalRequestSchema,
  updateSignalRequestSchema,
} from './mission.schema';
import { requirePermission } from '../../core/middlewares/permission';

const router = Router();

/**
 * @openapi
 * /intel:
 *   post:
 *     summary: Mission/Intel oluştur (Admin)
 *     tags: [Intel]
 *     responses:
 *       201:
 *         description: Intel oluşturuldu
 */
router.post(
  '/',
  requirePermission('signal/CREATE', ['ADMIN']),
  validator(createSignalRequestSchema),
  createSignalHandler,
);

/**
 * @openapi
 * /intel/current:
 *   get:
 *     summary: Aktif intel
 *     tags: [Intel]
 *     responses:
 *       200:
 *         description: Aktif intel
 */
router.get('/current', getCurrentSignalHandler);

/**
 * @openapi
 * /intel/current:
 *   patch:
 *     summary: Güncel intel düzenle (Admin)
 *     tags: [Intel]
 *     responses:
 *       200:
 *         description: Intel güncellendi
 */
router.patch(
  '/current',
  requirePermission('signal/CREATE', ['ADMIN']),
  validator(updateSignalRequestSchema),
  updateCurrentSignalHandler,
);

/**
 * @openapi
 * /intel/history:
 *   get:
 *     summary: Intel geçmişi (cycle bazlı)
 *     tags: [Intel]
 *     responses:
 *       200:
 *         description: Intel geçmişi
 */
router.get('/history', validator(getSignalHistoryRequestSchema), getSignalHistoryHandler);

/**
 * @openapi
 * /intel/cards:
 *   get:
 *     summary: Kullanıcının intel kartları
 *     tags: [Intel]
 *     responses:
 *       200:
 *         description: Intel kartları
 */
router.get('/cards', validator(getSignalHistoryRequestSchema), getSignalCardsHandler);

/**
 * @openapi
 * /intel/execute:
 *   post:
 *     summary: Intel uygula (Execute)
 *     tags: [Intel]
 *     responses:
 *       200:
 *         description: Intel uygulandı
 *       403:
 *         description: Execute gate tarafından engellendi
 */
router.post('/execute', validator(executeSignalRequestSchema), executeSignalHandler);

/**
 * @openapi
 * /intel/can-execute:
 *   get:
 *     summary: Execute edilebilir mi kontrol et
 *     tags: [Intel]
 *     responses:
 *       200:
 *         description: Execute durumu
 */
router.get('/can-execute', canExecuteHandler);

/**
 * @openapi
 * /intel/progress:
 *   get:
 *     summary: Streak, XP, level bilgisi
 *     tags: [Intel]
 *     responses:
 *       200:
 *         description: Kullanıcının intel progress bilgisi
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 dailyRewardEligible:
 *                   type: boolean
 *                   description: Günlük seri P1X bu hesaba ödenir mi (KARAR 53)
 *                 nextDailyStreakReward:
 *                   type: object
 *                   description: X64 · KARAR 61 — sıradaki günlük seri ödülü (sunucu hesaplar)
 *                   properties:
 *                     streak: { type: integer, description: 'Ödülün ödeneceği seri günü' }
 *                     p1x: { type: string, description: 'streak × DAILY_STREAK_P1X_PER_DAY (Decimal string)' }
 *                     when: { type: string, enum: [today, tomorrow] }
 *                     restart: { type: boolean, description: 'Seri kırık, 1''den başlar' }
 */
router.get('/progress', getProgressHandler);

/**
 * @openapi
 * /intel/streak/ceremony-ack:
 *   post:
 *     summary: THE ROAD — basamak seremonisi gösterildi (sunucu-otoriter tekrar koruması)
 *     tags: [Intel]
 *     responses:
 *       200:
 *         description: İşaretlenen satır sayısı
 */
router.post('/streak/ceremony-ack', ackStreakCeremonyHandler);

/**
 * @openapi
 * /intel/active-missions:
 *   get:
 *     summary: Intel active missions (sadece intel sayfası için)
 *     tags: [Intel]
 *     responses:
 *       200:
 *         description: Açık intel active missions
 */
router.get('/positions', getSignalPositionsHandler);

/**
 * @openapi
 * /intel/leaderboard/streak:
 *   get:
 *     summary: En uzun streak leaderboard
 *     tags: [Intel]
 *     parameters:
 *       - name: limit
 *         in: query
 *         schema:
 *           type: integer
 *           default: 50
 *     responses:
 *       200:
 *         description: Streak leaderboard
 */
router.get('/leaderboard/streak', getStreakLeaderboardHandler);

/**
 * @openapi
 * /intel/leaderboard/executions:
 *   get:
 *     summary: En çok execute leaderboard
 *     tags: [Intel]
 *     parameters:
 *       - name: limit
 *         in: query
 *         schema:
 *           type: integer
 *           default: 50
 *     responses:
 *       200:
 *         description: Execution leaderboard
 */
router.get('/leaderboard/executions', getExecutionLeaderboardHandler);

/**
 * @openapi
 * /intel/{id}/react:
 *   post:
 *     summary: Intel'e emoji reaksiyon ver
 *     tags: [Intel]
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Reaksiyon kaydedildi
 */
router.post('/:id/react', validator(reactToSignalRequestSchema), reactToSignalHandler);

/**
 * @openapi
 * /intel/{id}/reactions:
 *   get:
 *     summary: Intel reaksiyon sayaçları
 *     tags: [Intel]
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Reaksiyon sayaçları
 */
router.get('/:id/reactions', validator(getSignalReactionsRequestSchema), getReactionsHandler);

/**
 * @openapi
 * /intel/apply:
 *   post:
 *     summary: Intel'e katıl (DEPRECATED — use POST /intel/execute)
 *     tags: [Intel]
 *     deprecated: true
 *     responses:
 *       200:
 *         description: Intel'e katıldı
 */
router.post('/apply', applySignalHandler);

export default router;
