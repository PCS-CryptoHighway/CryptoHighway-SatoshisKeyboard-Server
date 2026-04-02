import { Router } from 'express';
import {
  applySignalHandler,
  canExecuteHandler,
  createSignalHandler,
  executeSignalHandler,
  getExecutionLeaderboardHandler,
  getCurrentSignalHandler,
  getProgressHandler,
  getReactionsHandler,
  getSignalCardsHandler,
  getSignalHistoryHandler,
  getSignalPositionsHandler,
  getStreakLeaderboardHandler,
  reactToSignalHandler,
  updateCurrentSignalHandler,
} from './signal.controller';
import { validator } from '../../core/middlewares/validator';
import {
  createSignalRequestSchema,
  getSignalHistoryRequestSchema,
  getSignalReactionsRequestSchema,
  reactToSignalRequestSchema,
  updateSignalRequestSchema,
} from './signal.schema';
import { requirePermission } from '../../core/middlewares/permission';

const router = Router();

/**
 * @openapi
 * /signals:
 *   post:
 *     summary: Sinyal oluştur (Admin)
 *     tags: [Signal]
 *     responses:
 *       201:
 *         description: Sinyal oluşturuldu
 */
router.post(
  '/',
  requirePermission('signal/CREATE', ['ADMIN']),
  validator(createSignalRequestSchema),
  createSignalHandler,
);

/**
 * @openapi
 * /signals/current:
 *   get:
 *     summary: Aktif sinyal
 *     tags: [Signal]
 *     responses:
 *       200:
 *         description: Aktif sinyal
 */
router.get('/current', getCurrentSignalHandler);

/**
 * @openapi
 * /signals/current:
 *   patch:
 *     summary: Güncel sinyali düzenle (Admin)
 *     tags: [Signal]
 *     responses:
 *       200:
 *         description: Sinyal güncellendi
 */
router.patch(
  '/current',
  requirePermission('signal/CREATE', ['ADMIN']),
  validator(updateSignalRequestSchema),
  updateCurrentSignalHandler,
);

/**
 * @openapi
 * /signals/history:
 *   get:
 *     summary: Sinyal geçmişi (cycle bazlı)
 *     tags: [Signal]
 *     responses:
 *       200:
 *         description: Sinyal geçmişi
 */
router.get('/history', validator(getSignalHistoryRequestSchema), getSignalHistoryHandler);

/**
 * @openapi
 * /signals/cards:
 *   get:
 *     summary: Kullanıcının sinyal kartları
 *     tags: [Signal]
 *     responses:
 *       200:
 *         description: Sinyal kartları
 */
router.get('/cards', validator(getSignalHistoryRequestSchema), getSignalCardsHandler);

/**
 * @openapi
 * /signals/execute:
 *   post:
 *     summary: Sinyali uygula (Execute)
 *     tags: [Signal]
 *     responses:
 *       200:
 *         description: Sinyal uygulandı
 *       403:
 *         description: Execute gate tarafından engellendi
 */
router.post('/execute', executeSignalHandler);

/**
 * @openapi
 * /signals/can-execute:
 *   get:
 *     summary: Execute edilebilir mi kontrol et
 *     tags: [Signal]
 *     responses:
 *       200:
 *         description: Execute durumu
 */
router.get('/can-execute', canExecuteHandler);

/**
 * @openapi
 * /signals/progress:
 *   get:
 *     summary: Streak, XP, level bilgisi
 *     tags: [Signal]
 *     responses:
 *       200:
 *         description: Kullanıcının sinyal progress bilgisi
 */
router.get('/progress', getProgressHandler);

/**
 * @openapi
 * /signals/positions:
 *   get:
 *     summary: Sinyal pozisyonları (sadece sinyal sayfası için)
 *     tags: [Signal]
 *     responses:
 *       200:
 *         description: Açık sinyal pozisyonları
 */
router.get('/positions', getSignalPositionsHandler);

/**
 * @openapi
 * /signals/leaderboard/streak:
 *   get:
 *     summary: En uzun streak leaderboard
 *     tags: [Signal]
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
 * /signals/leaderboard/executions:
 *   get:
 *     summary: En çok execute leaderboard
 *     tags: [Signal]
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
 * /signals/{id}/react:
 *   post:
 *     summary: Sinyale emoji reaksiyon ver
 *     tags: [Signal]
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
 * /signals/{id}/reactions:
 *   get:
 *     summary: Sinyal reaksiyon sayaçları
 *     tags: [Signal]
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
 * /signals/apply:
 *   post:
 *     summary: Sinyale katıl (DEPRECATED — use POST /signals/execute)
 *     tags: [Signal]
 *     deprecated: true
 *     responses:
 *       200:
 *         description: Sinyale katıldı
 */
router.post('/apply', applySignalHandler);

export default router;
