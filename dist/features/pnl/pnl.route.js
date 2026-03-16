"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const pnl_controller_1 = require("./pnl.controller");
const permission_1 = require("../../core/middlewares/permission");
const router = (0, express_1.Router)();
/**
 * @openapi
 * /pnl/stats:
 *   get:
 *     summary: PnL istatistikleri
 *     tags: [PnL]
 *     responses:
 *       200:
 *         description: PnL istatistikleri
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/stats', pnl_controller_1.getPnlStatsHandler);
/**
 * @openapi
 * /pnl/analysis:
 *   get:
 *     summary: Birleşik PnL analizi
 *     tags: [PnL]
 *     responses:
 *       200:
 *         description: PnL analizi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/analysis', pnl_controller_1.getUnifiedPnlStatsHandler);
/**
 * @openapi
 * /pnl/snapshot:
 *   post:
 *     summary: Portföy anlık görüntüsü tetikle (Admin)
 *     tags: [PnL]
 *     responses:
 *       200:
 *         description: Anlık görüntü oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/snapshot', (0, permission_1.requirePermission)('pnl/SNAPSHOT', ['ADMIN']), pnl_controller_1.triggerPortfolioSnapshotHandler);
exports.default = router;
//# sourceMappingURL=pnl.route.js.map