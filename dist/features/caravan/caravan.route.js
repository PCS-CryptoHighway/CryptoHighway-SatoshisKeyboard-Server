"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const caravan_item_route_1 = __importDefault(require("./item/caravan.item.route"));
const caravan_topup_route_1 = __importDefault(require("./topup/caravan.topup.route"));
const router = (0, express_1.Router)();
/**
 * Caravan Routes
 * GET/POST/PUT/DELETE /items -> Item işlemleri
 * GET/POST/PUT/DELETE /top-up    -> TopUp işlemleri
 */
router.use('/items', caravan_item_route_1.default);
//TODO: testler ve iş kuralları yazılacak
router.use('/topups', caravan_topup_route_1.default);
exports.default = router;
//# sourceMappingURL=caravan.route.js.map