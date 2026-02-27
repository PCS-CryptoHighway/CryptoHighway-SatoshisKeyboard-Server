"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const pnl_controller_1 = require("./pnl.controller");
const permission_1 = require("../../core/middlewares/permission");
const router = (0, express_1.Router)();
router.get('/stats', pnl_controller_1.getPnlStatsHandler);
router.get('/analysis', pnl_controller_1.getUnifiedPnlStatsHandler);
router.post('/snapshot', (0, permission_1.requirePermission)('pnl/SNAPSHOT', ['ADMIN']), pnl_controller_1.triggerPortfolioSnapshotHandler);
exports.default = router;
//# sourceMappingURL=pnl.route.js.map