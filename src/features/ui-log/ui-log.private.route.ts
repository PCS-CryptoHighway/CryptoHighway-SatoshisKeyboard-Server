import { Router } from 'express';
import { validator } from '../../core/middlewares/validator';
import { listUiLogQuerySchema } from './ui-log.schema';
import { listUiLogsHandler } from './ui-log.controller';

const router = Router();

/**
 * @openapi
 * /logs/error:
 *   get:
 *     summary: UI hata loglarını listele (Yetkilendirilmiş)
 *     tags: [UiLog]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *       - $ref: '#/components/parameters/SearchParam'
 *     responses:
 *       200:
 *         description: Log listesi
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
router.get('/error', validator(listUiLogQuerySchema), listUiLogsHandler);

export default router;

