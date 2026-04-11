"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const lfa_controller_1 = require("./lfa.controller");
const validator_1 = require("../../core/middlewares/validator");
const lfa_schema_1 = require("./lfa.schema");
const router = (0, express_1.Router)();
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
router.post('/claim', (0, validator_1.validator)(lfa_schema_1.lfaClaimSchema), lfa_controller_1.claimLfaHandler);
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
router.post('/score', (0, validator_1.validator)(lfa_schema_1.lfaSubmitScoreSchema), lfa_controller_1.submitLfaScoreHandler);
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
router.get('/stats', lfa_controller_1.getUserLfaStatsHandler);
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
router.get('/badge', lfa_controller_1.getBadgeStatusHandler);
/**
 * @openapi
 * /lfa/debug:
 *   get:
 *     summary: Debug — Tüm kullanıcı LFA verileri (wallet, items, badge, stats)
 *     tags: [LFA]
 *     responses:
 *       200:
 *         description: Debug verileri
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/debug', lfa_controller_1.getLfaDebugHandler);
exports.default = router;
//# sourceMappingURL=lfa.route.js.map