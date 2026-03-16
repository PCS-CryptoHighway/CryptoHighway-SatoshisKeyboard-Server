import { Router } from 'express';
import * as refundController from './refund.controller';
import { authenticator } from '../../core/middlewares/auth';

const router = Router();

// Admin routes (requires authentication)
/**
 * @openapi
 * /refund/process:
 *   post:
 *     summary: İade işlemi başlat (Admin)
 *     tags: [Refund]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               purchaseId:
 *                 type: string
 *               reason:
 *                 type: string
 *     responses:
 *       200:
 *         description: İade işlendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *       401:
 *         description: Yetkisiz
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post('/process', authenticator, refundController.processRefund);

/**
 * @openapi
 * /refund/list:
 *   get:
 *     summary: İade listesi (Admin)
 *     tags: [Refund]
 *     responses:
 *       200:
 *         description: İade listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 *       401:
 *         description: Yetkisiz
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/list', authenticator, refundController.listRefunds);

/**
 * @openapi
 * /refund/{id}:
 *   get:
 *     summary: İade detayı getir (Admin)
 *     tags: [Refund]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: İade detayı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *       404:
 *         description: Bulunamadı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/:id', authenticator, refundController.getRefund);

// Google Play RTDN Webhook (no auth - Pub/Sub uses service account)
// IMPORTANT: Bu endpoint için IP whitelist veya signature verification eklenebilir
/**
 * @openapi
 * /refund/webhook/google:
 *   post:
 *     summary: Google Play RTDN webhook
 *     tags: [Refund]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               message:
 *                 type: object
 *               subscription:
 *                 type: string
 *     responses:
 *       200:
 *         description: Webhook işlendi
 */
router.post('/webhook/google', refundController.handleGoogleWebhook);

export default router;
