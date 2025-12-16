"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.lfaSubmitScoreCommandSchema = exports.lfaSubmitScoreSchema = exports.lfaClaimCommandSchema = exports.lfaClaimSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.lfaClaimSchema = zod_1.default.object({
    body: zod_1.default
        .object({
        combo: zod_1.default.number().int().min(1, 'Combo must be greater than 0'),
    })
        .strict(),
});
exports.lfaClaimCommandSchema = zod_1.default
    .object({
    userId: zod_1.default.string().min(1, 'User ID is required'),
    combo: zod_1.default.number().int().min(1, 'Combo must be greater than 0'),
})
    .strict();
exports.lfaSubmitScoreSchema = zod_1.default.object({
    body: zod_1.default
        .object({
        score: zod_1.default.number().int().min(0, 'Score must be a non-negative integer'),
        mr: zod_1.default.number().min(0, 'MR must be a non-negative integer'),
    })
        .strict(),
});
exports.lfaSubmitScoreCommandSchema = zod_1.default
    .object({
    userId: zod_1.default.string().min(1, 'User ID is required'),
    score: zod_1.default.number().int().min(0, 'Score must be a non-negative integer'),
    mr: zod_1.default.number().min(0, 'MR must be a non-negative integer'),
})
    .strict();
//# sourceMappingURL=lfa.schema.js.map