"use strict";
// Marketplace V2 - Main Router
// Bu dosyayı app.ts'e import edip /marketplace path altında kullanın
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const market_deployment_route_1 = __importDefault(require("./deployment/market.deployment.route"));
const market_trade_route_1 = __importDefault(require("./trade/market.trade.route"));
const trade_pair_route_1 = __importDefault(require("./pair/trade.pair.route"));
const router = (0, express_1.Router)();
// Mount sub-routes
router.use('/', market_deployment_route_1.default); // /marketplace/deployments, /marketplace/market/*, /marketplace/snapshot/*
router.use('/trades', market_trade_route_1.default); // /marketplace/trades, /marketplace/trades/me, /marketplace/trades/ohlc/:pairId
router.use('/pairs', trade_pair_route_1.default); // /marketplace/pairs
exports.default = router;
//# sourceMappingURL=marketplace.route.js.map