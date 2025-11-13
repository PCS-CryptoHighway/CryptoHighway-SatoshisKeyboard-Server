"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const trade_schema_1 = require("./trade.schema");
const validator_1 = require("../../../core/middlewares/validator");
const trade_controller_1 = require("./trade.controller");
const permission_1 = require("../../../core/middlewares/permission");
const router = (0, express_1.Router)();
router.post('/', (0, permission_1.requirePermission)('trade/CREATE', ['USER']), (0, validator_1.validator)(trade_schema_1.createP2PTradeRequestSchema), trade_controller_1.createP2PTradeHandler);
router.get('/', (0, permission_1.requirePermission)('trade/READ', ['USER', 'ADMIN']), trade_controller_1.listP2PTradesHandler);
exports.default = router;
//# sourceMappingURL=trade.route.js.map