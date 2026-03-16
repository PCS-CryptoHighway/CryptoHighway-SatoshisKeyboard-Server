"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSignalHistoryRequestSchema = exports.updateSignalCommandSchema = exports.updateSignalRequestSchema = exports.createSignalCommandSchema = exports.createSignalRequestSchema = exports.signalAssetSchema = void 0;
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
exports.updateSignalRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        truePositionLabel: zod_1.z.string().optional(),
        currentMarket: zod_1.z.string().optional(),
        marketTrend: zod_1.z.string().optional(),
        trendValue: zod_1.z.number().optional(),
        mediumTermProbability: zod_1.z.string().optional(),
        mtpiValue: zod_1.z.number().optional(),
        longTermProbability: zod_1.z.string().optional(),
        ltpiValue: zod_1.z.number().optional(),
        description: zod_1.z.string().optional(),
        assets: zod_1.z.array(exports.signalAssetSchema).optional(),
    }),
});
exports.updateSignalCommandSchema = zod_1.z.object({
    truePositionLabel: zod_1.z.string().optional(),
    currentMarket: zod_1.z.string().optional(),
    marketTrend: zod_1.z.string().optional(),
    trendValue: zod_1.z.number().optional(),
    mediumTermProbability: zod_1.z.string().optional(),
    mtpiValue: zod_1.z.number().optional(),
    longTermProbability: zod_1.z.string().optional(),
    ltpiValue: zod_1.z.number().optional(),
    description: zod_1.z.string().optional(),
    assets: zod_1.z.array(exports.signalAssetSchema).optional().refine((assets) => {
        if (!assets)
            return true; // It's strictly optional
        const total = assets.reduce((sum, asset) => sum + asset.percentage, 0);
        return Math.abs(total - 100) < 0.1;
    }, {
        message: 'Total percentage must be 100%',
    }),
});
exports.getSignalHistoryRequestSchema = zod_1.z.object({
    query: zod_1.z.object({
        cursor: zod_1.z.string().optional(),
        limit: zod_1.z
            .string()
            .optional()
            .transform(v => (v ? parseInt(v, 10) : 20))
            .refine(v => Number.isInteger(v) && v > 0 && v <= 100, {
            message: 'Limit must be between 1 and 100',
        }),
        from: zod_1.z
            .string()
            .optional()
            .refine(v => v === undefined || !Number.isNaN(new Date(v).getTime()), {
            message: 'from must be a valid date string',
        }),
        to: zod_1.z
            .string()
            .optional()
            .refine(v => v === undefined || !Number.isNaN(new Date(v).getTime()), {
            message: 'to must be a valid date string',
        }),
        includeCurrent: zod_1.z
            .string()
            .optional()
            .transform(v => v === 'true'),
    }),
});
//# sourceMappingURL=signal.schema.js.map