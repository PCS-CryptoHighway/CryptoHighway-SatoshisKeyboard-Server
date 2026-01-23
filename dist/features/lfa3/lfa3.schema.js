"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.lfa3SubmitScoreCommandSchema = exports.lfa3SubmitScoreSchema = exports.lfa3ClaimCommandSchema = exports.lfa3ClaimSchema = void 0;
const zod_1 = __importDefault(require("zod"));
const lfa3_config_1 = require("./lfa3.config");
exports.lfa3ClaimSchema = zod_1.default.object({
    body: zod_1.default
        .object({
        combo: zod_1.default.number().int().min(lfa3_config_1.MIN_CLAIM_COMBO, `Combo must be at least ${lfa3_config_1.MIN_CLAIM_COMBO}`),
    })
        .strict(),
});
exports.lfa3ClaimCommandSchema = zod_1.default
    .object({
    userId: zod_1.default.string().min(1, 'User ID is required'),
    combo: zod_1.default.number().int().min(lfa3_config_1.MIN_CLAIM_COMBO, `Combo must be at least ${lfa3_config_1.MIN_CLAIM_COMBO}`),
})
    .strict();
// Overload submit - combo sayısını gönderir (leaderboard için)
exports.lfa3SubmitScoreSchema = zod_1.default.object({
    body: zod_1.default
        .object({
        combo: zod_1.default.number().int().min(1, 'Combo must be at least 1'),
    })
        .strict(),
});
exports.lfa3SubmitScoreCommandSchema = zod_1.default
    .object({
    userId: zod_1.default.string().min(1, 'User ID is required'),
    combo: zod_1.default.number().int().min(1, 'Combo must be at least 1'),
})
    .strict();
//# sourceMappingURL=lfa3.schema.js.map