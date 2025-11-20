"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.finishMergefallCommandSchema = exports.submitMergefallScoreCommandSchema = exports.submitMergefallScoreRequestSchema = exports.createMergefallCommandSchema = void 0;
const zod_1 = require("zod");
exports.createMergefallCommandSchema = zod_1.z.object({
    userId: zod_1.z.string().min(1),
});
exports.submitMergefallScoreRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        tier: zod_1.z.enum([
            'TIER_2',
            'TIER_3',
            'TIER_4',
            'TIER_5',
            'TIER_6',
            'TIER_7',
            'TIER_8',
            'TIER_9',
            'TIER_10',
        ]),
    }),
});
exports.submitMergefallScoreCommandSchema = zod_1.z.object({
    userId: zod_1.z.string().min(1),
    mergefallId: zod_1.z.string().min(1),
    tier: zod_1.z.enum([
        'TIER_2',
        'TIER_3',
        'TIER_4',
        'TIER_5',
        'TIER_6',
        'TIER_7',
        'TIER_8',
        'TIER_9',
        'TIER_10',
    ]),
});
exports.finishMergefallCommandSchema = zod_1.z.object({
    mergefallId: zod_1.z.string().min(1),
    userId: zod_1.z.string().min(1),
});
//# sourceMappingURL=mergefall.schema.js.map