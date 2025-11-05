"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const health_controller_1 = require("./health.controller");
const router = (0, express_1.Router)();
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
router.get('/', health_controller_1.health);
exports.default = router;
//# sourceMappingURL=health.routes.js.map