"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const user_service_1 = require("../user/user.service");
const router = (0, express_1.Router)();
const EARLY_BIRD_LIMIT = 10000;
/**
 * GET /stats/user-count
 * Public endpoint - İlk 10.000 kullanıcı için sayaç
 * Response: { count: number, limit: number, remaining: number }
 */
router.get('/user-count', async (_req, res, next) => {
    try {
        const count = await (0, user_service_1.getUserCount)();
        const remaining = Math.max(0, EARLY_BIRD_LIMIT - count);
        res.status(200).json({
            data: {
                count,
                limit: EARLY_BIRD_LIMIT,
                remaining,
                isEarlyBirdActive: remaining > 0,
            },
        });
    }
    catch (error) {
        next(error);
    }
});
exports.default = router;
//# sourceMappingURL=statistics.public.route.js.map