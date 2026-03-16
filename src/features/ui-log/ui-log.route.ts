import { Router } from 'express';
import { validator } from '../../core/middlewares/validator';
import { createUiLogRequestSchema } from './ui-log.schema';
import { createUiLogHandler } from './ui-log.controller';

const router = Router();

/**
 * @openapi
 * /logs/error:
 *   post:
 *     summary: UI hata logu oluştur
 *     tags: [UiLog]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [message]
 *             properties:
 *               level:
 *                 type: string
 *                 example: error
 *               message:
 *                 type: string
 *               stack:
 *                 type: string
 *               userAgent:
 *                 type: string
 *               url:
 *                 type: string
 *     responses:
 *       201:
 *         description: Log oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *       400:
 *         description: Validation hatası
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post('/error', validator(createUiLogRequestSchema), createUiLogHandler);

export default router;
