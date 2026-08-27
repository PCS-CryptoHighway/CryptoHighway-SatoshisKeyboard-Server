import { Router } from 'express';
import {
  blockUserHandler,
  unblockUserHandler,
  reportMessageHandler,
  chatHistoryHandler,
  listDmThreadsHandler,
  markReadHandler,
} from './chat.controller';

const router = Router();

/**
 * @openapi
 * /chat/blocks:
 *   post:
 *     summary: Bir kullanıcıyı engelle (App Store 1.2 — UGC zorunluluğu)
 *     tags: [Chat]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId]
 *             properties:
 *               userId: { type: string }
 *     responses:
 *       200: { description: Engellendi }
 */
router.post('/blocks', blockUserHandler);

/**
 * @openapi
 * /chat/blocks/{id}:
 *   delete:
 *     summary: Engeli kaldır
 *     tags: [Chat]
 *     responses:
 *       200: { description: Engel kaldırıldı }
 */
router.delete('/blocks/:id', unblockUserHandler);

/**
 * @openapi
 * /chat/reports:
 *   post:
 *     summary: Bir mesajı raporla (App Store 1.2 — UGC zorunluluğu)
 *     description: Rapor mesajı GİZLEMEZ — moderasyon bir sayıya değil bir KARARA bağlıdır.
 *     tags: [Chat]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [messageId, reason]
 *             properties:
 *               messageId: { type: string }
 *               reason: { type: string }
 *     responses:
 *       201: { description: Raporlandı }
 */
router.post('/reports', reportMessageHandler);

/**
 * @openapi
 * /chat/history:
 *   get:
 *     summary: Kanal geçmişi (engellenenler filtreli)
 *     tags: [Chat]
 *     parameters:
 *       - in: query
 *         name: channel
 *         schema: { type: string, enum: [world, party, dm] }
 *       - in: query
 *         name: roomId
 *         schema: { type: string }
 *       - in: query
 *         name: peerId
 *         schema: { type: string }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, maximum: 100, default: 50 }
 *     responses:
 *       200: { description: Mesajlar }
 */
router.get('/threads', listDmThreadsHandler);
router.post('/read', markReadHandler);
router.get('/history', chatHistoryHandler);

export default router;
