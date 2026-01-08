"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../../core/middlewares/validator");
const market_order_schema_1 = require("./market.order.schema");
const market_order_controller_1 = require("./market.order.controller");
const schema_1 = require("../../../core/types/schema");
const router = (0, express_1.Router)();
// Orders
router.post('/orders', (0, validator_1.validator)(market_order_schema_1.createMarketOrderRequestSchema), market_order_controller_1.createMarketOrderHandler);
router.get('/orders', (0, validator_1.validator)(schema_1.listItemRequestSchema), market_order_controller_1.listUserOrdersHandler);
router.delete('/orders/:id', (0, validator_1.validator)(market_order_schema_1.cancelMarketOrderRequestSchema), market_order_controller_1.cancelMarketOrderHandler);
// Market (instant buy/sell)
router.post('/market/buy', (0, validator_1.validator)(market_order_schema_1.marketBuyRequestSchema), market_order_controller_1.marketBuyHandler);
router.post('/market/sell', (0, validator_1.validator)(market_order_schema_1.marketSellRequestSchema), market_order_controller_1.marketSellHandler);
router.get('/market/quote', (0, validator_1.validator)(market_order_schema_1.getMarketQuoteRequestSchema), market_order_controller_1.getMarketQuoteHandler);
// Snapshot (UI polling)
router.get('/snapshot/:id', (0, validator_1.validator)(schema_1.idParamSchema), market_order_controller_1.getMarketSnapshotHandler);
exports.default = router;
//# sourceMappingURL=market.order.route.js.map