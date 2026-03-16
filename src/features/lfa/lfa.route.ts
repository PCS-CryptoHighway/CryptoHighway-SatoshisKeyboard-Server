import { Router } from 'express';
import { claimLfaHandler, submitLfaScoreHandler, getUserLfaStatsHandler } from './lfa.controller';
import { validator } from '../../core/middlewares/validator';
import { lfaClaimSchema, lfaSubmitScoreSchema } from './lfa.schema';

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

export default router;
