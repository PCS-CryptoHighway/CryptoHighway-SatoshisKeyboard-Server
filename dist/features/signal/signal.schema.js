"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSignalCommandSchema = exports.createSignalRequestSchema = exports.signalAssetSchema = void 0;
const zod_1 = require("zod");
exports.signalAssetSchema = zod_1.z.object({
    symbol: zod_1.z.string().min(1),
    percentage: zod_1.z.number().min(0).max(100),
});
exports.createSignalRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        truePositionLabel: zod_1.z.string().optional(),
        currentMarket: zod_1.z.string(),
        marketTrend: zod_1.z.string(),
        trendValue: zod_1.z.number(),
        mediumTermProbability: zod_1.z.string(),
        mtpiValue: zod_1.z.number(),
        longTermProbability: zod_1.z.string(),
        ltpiValue: zod_1.z.number(),
        description: zod_1.z.string(),
        assets: zod_1.z.array(exports.signalAssetSchema),
    }),
});
exports.createSignalCommandSchema = zod_1.z.object({
    truePositionLabel: zod_1.z.string().optional(),
    currentMarket: zod_1.z.string(),
    marketTrend: zod_1.z.string(),
    trendValue: zod_1.z.number(),
    mediumTermProbability: zod_1.z.string(),
    mtpiValue: zod_1.z.number(),
    longTermProbability: zod_1.z.string(),
    ltpiValue: zod_1.z.number(),
    description: zod_1.z.string(),
    assets: zod_1.z.array(exports.signalAssetSchema).refine(assets => {
        const total = assets.reduce((sum, asset) => sum + asset.percentage, 0);
        return Math.abs(total - 100) < 0.1;
    }, {
        message: 'Total percentage must be 100%',
    }),
});
//# sourceMappingURL=signal.schema.js.map