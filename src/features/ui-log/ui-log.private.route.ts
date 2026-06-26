import { Router } from 'express';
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
// FIX (audit MEDIUM): route validator yanlış şemayı (listUiLogQuerySchema: from/to/limit)
// doğruluyordu; handler authoritative listItemRequestSchema (cursor/limit/query/sort) ile
// parse ediyor → ölü/tutarsız doğrulama kaldırıldı, tek doğrulama yolu handler'da.
router.get('/error', listUiLogsHandler);

export default router;

