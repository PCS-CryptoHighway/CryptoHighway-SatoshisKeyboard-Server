import { Router } from 'express';
import {
  getBadgeStatusHandler,
  getLfaDebugHandler,
} from './lfa.controller';

const router = Router();

/**
 * @openapi
 * /lfa/badge:
 *   get:
 *     summary: LFA badge durumu — set tamamlanma + aktif pasifler
 *     tags: [LFA]
 *     responses:
 *       200:
 *         description: Badge durumu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/badge', getBadgeStatusHandler);

/**
 * @openapi
 * /lfa/debug:
 *   get:
 *     summary: Debug — Tüm kullanıcı LFA verileri (memoryCore, items, badge)
 *     tags: [LFA]
 *     responses:
 *       200:
 *         description: Debug verileri
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/debug', getLfaDebugHandler);

export default router;
