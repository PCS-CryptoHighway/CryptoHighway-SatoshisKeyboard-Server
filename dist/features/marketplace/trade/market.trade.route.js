"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../../core/middlewares/validator");
const market_trade_controller_1 = require("./market.trade.controller");
const schema_1 = require("../../../core/types/schema");
const router = (0, express_1.Router)();
// Public trade history
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), market_trade_controller_1.listMarketTradesHandler);
// User's own trade history
router.get('/me', (0, validator_1.validator)(schema_1.listItemRequestSchema), market_trade_controller_1.listUserTradesHandler);
// OHLC chart data
router.get('/ohlc/:id', (0, validator_1.validator)(schema_1.idParamSchema), market_trade_controller_1.getOHLCDataHandler);
exports.default = router;
//# sourceMappingURL=market.trade.route.js.map