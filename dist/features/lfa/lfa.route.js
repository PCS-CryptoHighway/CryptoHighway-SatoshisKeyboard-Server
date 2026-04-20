"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const lfa_controller_1 = require("./lfa.controller");
const router = (0, express_1.Router)();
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
router.get('/debug', lfa_controller_1.getLfaDebugHandler);
exports.default = router;
//# sourceMappingURL=lfa.route.js.map