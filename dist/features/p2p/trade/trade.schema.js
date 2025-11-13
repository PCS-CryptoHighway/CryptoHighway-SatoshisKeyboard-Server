"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createP2PTradeCommandSchema = exports.createP2PTradeRequestSchema = void 0;
const zod_1 = __importDefault(require("zod"));
const nonNegativeDecimal = zod_1.default
    .union([zod_1.default.string(), zod_1.default.number()])
    .transform(v => v.toString())
    .refine(v => /^\d+(\.\d+)?$/.test(v), 'Value must be a number and not negative')
    .refine(v => Number(v) >= 0, 'Value must be not negative');
exports.createP2PTradeRequestSchema = zod_1.default.object({
    body: zod_1.default.object({
        qty: nonNegativeDecimal,
        offerId: zod_1.default.string().min(1, 'Offer ID is required'),
    }),
});
exports.createP2PTradeCommandSchema = zod_1.default.object({
    offerId: zod_1.default.string().min(1, 'Offer ID is required'),
    buyerId: zod_1.default.string(),
    qty: nonNegativeDecimal,
});
//# sourceMappingURL=trade.schema.js.map