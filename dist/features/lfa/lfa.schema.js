"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.lfaClaimCommandSchema = exports.lfaClaimSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.lfaClaimSchema = zod_1.default
    .object({
    body: zod_1.default
        .object({
        combo: zod_1.default.number().int().min(1, 'Combo must be greater than 0'),
    })
        .strict(),
})
    .strict();
exports.lfaClaimCommandSchema = zod_1.default
    .object({
    userId: zod_1.default.string().min(1, 'User ID is required'),
    combo: zod_1.default.number().int().min(1, 'Combo must be greater than 0'),
})
    .strict();
//# sourceMappingURL=lfa.schema.js.map