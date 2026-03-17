"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const caravan_ad_reward_controller_1 = require("./ad-reward/caravan.ad-reward.controller");
const router = (0, express_1.Router)();
/**
 * Public caravan routes (auth gerekmez).
 * AdMob SSV callback — Google doğrudan çağırır.
 */
router.get('/ad-reward/callback', caravan_ad_reward_controller_1.ssvCallbackHandler);
exports.default = router;
//# sourceMappingURL=caravan.public.route.js.map