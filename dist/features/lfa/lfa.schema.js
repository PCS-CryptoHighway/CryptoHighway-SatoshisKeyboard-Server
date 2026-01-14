"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.lfaSubmitScoreCommandSchema = exports.lfaSubmitScoreSchema = exports.lfaClaimCommandSchema = exports.lfaClaimSchema = void 0;
const zod_1 = __importDefault(require("zod"));
const lfa_config_1 = require("./lfa.config");
exports.lfaClaimSchema = zod_1.default.object({
    body: zod_1.default
        .object({
        combo: zod_1.default.number().int().min(lfa_config_1.MIN_CLAIM_COMBO, `Combo must be at least ${lfa_config_1.MIN_CLAIM_COMBO}`),
    })
        .strict(),
});
exports.lfaClaimCommandSchema = zod_1.default
    .object({
    userId: zod_1.default.string().min(1, 'User ID is required'),
    combo: zod_1.default.number().int().min(lfa_config_1.MIN_CLAIM_COMBO, `Combo must be at least ${lfa_config_1.MIN_CLAIM_COMBO}`),
})
    .strict();
// Overload submit - combo sayısını gönderir (leaderboard için)
exports.lfaSubmitScoreSchema = zod_1.default.object({
    body: zod_1.default
        .object({
        combo: zod_1.default.number().int().min(1, 'Combo must be at least 1'),
    })
        .strict(),
});
exports.lfaSubmitScoreCommandSchema = zod_1.default
    .object({
    userId: zod_1.default.string().min(1, 'User ID is required'),
    combo: zod_1.default.number().int().min(1, 'Combo must be at least 1'),
})
    .strict();
//# sourceMappingURL=lfa.schema.js.map