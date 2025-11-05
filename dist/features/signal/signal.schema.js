"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSignalCommandSchema = exports.createSignalRequestSchema = void 0;
const zod_1 = require("zod");
exports.createSignalRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        truePosition: zod_1.z.string(),
        btcPercentage: zod_1.z.number(),
        ethPercentage: zod_1.z.number(),
        cashPercentage: zod_1.z.number(),
        currentMarket: zod_1.z.string(),
        marketTrend: zod_1.z.string(),
        trendValue: zod_1.z.number(),
        mediumTermProbability: zod_1.z.string(),
        mtpiValue: zod_1.z.number(),
        longTermProbability: zod_1.z.string(),
        ltpiValue: zod_1.z.number(),
        description: zod_1.z.string(),
    }),
});
exports.createSignalCommandSchema = zod_1.z.object({
    truePosition: zod_1.z.string(),
    btcPercentage: zod_1.z.number(),
    ethPercentage: zod_1.z.number(),
    cashPercentage: zod_1.z.number(),
    currentMarket: zod_1.z.string(),
    marketTrend: zod_1.z.string(),
    trendValue: zod_1.z.number(),
    mediumTermProbability: zod_1.z.string(),
    mtpiValue: zod_1.z.number(),
    longTermProbability: zod_1.z.string(),
    ltpiValue: zod_1.z.number(),
    description: zod_1.z.string(),
});
//# sourceMappingURL=signal.schema.js.map