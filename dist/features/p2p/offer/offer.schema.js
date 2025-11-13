"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createP2POfferCommandSchema = exports.createP2POfferRequestSchema = void 0;
const zod_1 = __importDefault(require("zod"));
const client_1 = require("@prisma/client");
const nonNegativeDecimal = zod_1.default
    .union([zod_1.default.string(), zod_1.default.number()])
    .transform(v => v.toString())
    .refine(v => /^\d+(\.\d+)?$/.test(v), 'Value must be a number and not negative')
    .refine(v => Number(v) >= 0, 'Value must be not negative');
exports.createP2POfferRequestSchema = zod_1.default.object({
    body: zod_1.default.object({
        baseAsset: zod_1.default.nativeEnum(client_1.P2PBaseAsset),
        quoteAsset: zod_1.default.nativeEnum(client_1.P2PQuoteAsset),
        unitPrice: nonNegativeDecimal,
        totalQty: nonNegativeDecimal,
    }),
});
exports.createP2POfferCommandSchema = zod_1.default
    .object({
    ownerId: zod_1.default.string(),
    baseAsset: zod_1.default.nativeEnum(client_1.P2PBaseAsset),
    quoteAsset: zod_1.default.nativeEnum(client_1.P2PQuoteAsset),
    unitPrice: nonNegativeDecimal,
    totalQty: nonNegativeDecimal,
})
    .strict();
//# sourceMappingURL=offer.schema.js.map