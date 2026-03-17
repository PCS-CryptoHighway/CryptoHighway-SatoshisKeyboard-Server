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
 * Caravan Routes (authenticated)
 * GET/POST/PUT/DELETE /items  -> Item işlemleri
 * GET/POST/PUT/DELETE /topups -> TopUp işlemleri
 *
 * NOT: /ad-reward/callback public route'dadır (caravan.public.route.ts)
 * çünkü Google AdMob SSV callback auth header içermez.
 */
router.use('/items', caravan_item_route_1.default);
router.use('/topups', caravan_topup_route_1.default);
exports.default = router;
//# sourceMappingURL=caravan.route.js.map