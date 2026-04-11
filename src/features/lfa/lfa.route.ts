import { Router } from 'express';
import {
  claimLfaHandler,
  startLfaOnegetsuHandler,
  submitLfaScoreHandler,
  getUserLfaStatsHandler,
  getBadgeStatusHandler,
  getLfaDebugHandler,
} from './lfa.controller';
import { validator } from '../../core/middlewares/validator';
import { lfaClaimSchema, lfaStartOnegetsuSchema, lfaSubmitScoreSchema } from './lfa.schema';

const router = Router();

/**
 * @openapi
 * /lfa/claim:
 *   post:
 *     summary: LFA ödülü talep et
 *     tags: [LFA]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [type]
 *             properties:
 *               type:
 *                 type: string
 *     responses:
 *       200:
 *         description: Ödül talep edildi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/claim', validator(lfaClaimSchema), claimLfaHandler);

/**
 * @openapi
 * /lfa/score:
 *   post:
 *     summary: LFA skoru gönder
 *     tags: [LFA]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [score, gameId]
 *             properties:
 *               score:
 *                 type: integer
 *               gameId:
 *                 type: string
 *     responses:
 *       200:
 *         description: Skor gönderildi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/score', validator(lfaSubmitScoreSchema), submitLfaScoreHandler);

/**
 * @openapi
 * /lfa/onegetsu/start:
 *   post:
 *     summary: Onegetsu oturumunu başlatır (Zincir Katlayıcı)
 *     tags: [LFA]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Oturum başladı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/onegetsu/start', validator(lfaStartOnegetsuSchema), startLfaOnegetsuHandler);


/**
 * @openapi
 * /lfa/stats:
 *   get:
 *     summary: Kullanıcının LFA istatistikleri
 *     tags: [LFA]
 *     responses:
 *       200:
 *         description: LFA istatistikleri
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/stats', getUserLfaStatsHandler);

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
 *     summary: Debug — Tüm kullanıcı LFA verileri (memoryCore, items, badge, stats)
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
