import { Router } from 'express';
import { health } from './health.controller';

const router = Router();

/**
 * @openapi
 * /health:
 *   get:
 *     summary: Uygulamanın sağlığını kontrol eder
 *     tags:
 *       - Health
 *     responses:
 *       200:
 *         description: Uygulama ve servisler sağlıklı
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: ok
 *                 db:
 *                   type: string
 *                   example: Connected
 *                 firebase:
 *                   type: string
 *                   example: Connected
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 *       503:
 *         description: Uygulama veya servislerde hata var
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: error
 *                 db:
 *                   type: string
 *                   example: Disconnected
 *                 firebase:
 *                   type: string
 *                   example: Disconnected
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 */
router.get('/', health);

export default router;
