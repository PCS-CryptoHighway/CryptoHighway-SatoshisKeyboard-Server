"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.manualDistributionSchema = exports.listDistributionsSchema = exports.updateRewardConfigSchema = exports.createRewardConfigSchema = exports.rewardTierSchema = exports.rewardItemSchema = void 0;
const zod_1 = require("zod");
const client_1 = require("@prisma/client");
exports.rewardItemSchema = zod_1.z.object({
    type: zod_1.z.enum(['P1X', 'GOLD', 'ITEM', 'GOLD']),
    amount: zod_1.z.number().min(0),
    itemCode: zod_1.z.string().optional(), // Required if type is ITEM
});
exports.rewardTierSchema = zod_1.z.object({
    minRank: zod_1.z.number().int().min(1),
    maxRank: zod_1.z.number().int().min(1),
    rewards: zod_1.z.array(exports.rewardItemSchema),
});
exports.createRewardConfigSchema = zod_1.z.object({
    body: zod_1.z.object({
        leaderboardId: zod_1.z.string().min(1),
        periodType: zod_1.z.nativeEnum(client_1.LeaderboardPeriodType),
        isActive: zod_1.z.boolean().optional(),
        tiers: zod_1.z.array(exports.rewardTierSchema).min(1),
    }),
});
exports.updateRewardConfigSchema = zod_1.z.object({
    body: zod_1.z.object({
        isActive: zod_1.z.boolean().optional(),
        tiers: zod_1.z.array(exports.rewardTierSchema).optional(),
    }),
    params: zod_1.z.object({
        id: zod_1.z.string().uuid(),
    }),
});
exports.listDistributionsSchema = zod_1.z.object({
    query: zod_1.z.object({
        leaderboardId: zod_1.z.string().min(1).optional(),
        periodType: zod_1.z.nativeEnum(client_1.LeaderboardPeriodType).optional(),
        /**
         * ISO string (UTC) – filtreleme için başlangıç tarihi.
         * periodStart alanına göre filtreler.
         */
        from: zod_1.z.string().datetime().optional(),
        /**
         * ISO string (UTC) – filtreleme için bitiş tarihi.
         * periodStart alanına göre filtreler.
         */
        to: zod_1.z.string().datetime().optional(),
    }),
});
exports.manualDistributionSchema = zod_1.z.object({
    body: zod_1.z.object({
        leaderboardId: zod_1.z.string().min(1),
        periodType: zod_1.z.nativeEnum(client_1.LeaderboardPeriodType),
        offsetDays: zod_1.z.number().int().optional().default(1), // 1 = yesterday
    }),
});
//# sourceMappingURL=leaderboard.reward.schema.js.map