"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getOfferRequestSchema = exports.deleteOfferRequestSchema = exports.changeOfferStatusCommandSchema = exports.createOfferCommandSchema = exports.createOfferRequestSchema = void 0;
const client_1 = require("@prisma/client");
const zod_1 = require("zod");
const schema_1 = require("../../core/types/schema");
/** Teklif oluşturma isteği/komutu şemaları. */
exports.createOfferRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        fromCurrency: zod_1.z.nativeEnum(client_1.Currency),
        fromAmount: zod_1.z.string().refine(val => !isNaN(Number(val)) && Number(val) > 0, {
            message: 'fromAmount must be a positive number',
        }),
        toCurrency: zod_1.z.nativeEnum(client_1.Currency),
        toAmount: zod_1.z.string().refine(val => !isNaN(Number(val)) && Number(val) > 0, {
            message: 'toAmount must be a positive number',
        }),
    }),
});
exports.createOfferCommandSchema = zod_1.z.object({
    makerId: zod_1.z.string(),
    fromCurrency: zod_1.z.nativeEnum(client_1.Currency),
    fromAmount: zod_1.z.coerce.number().positive(),
    toCurrency: zod_1.z.nativeEnum(client_1.Currency),
    toAmount: zod_1.z.coerce.number().positive(),
});
exports.changeOfferStatusCommandSchema = zod_1.z.object({
    id: zod_1.z.string().min(1, 'id is required'),
    status: zod_1.z.nativeEnum(client_1.OfferStatus),
});
exports.deleteOfferRequestSchema = schema_1.idParamSchema;
exports.getOfferRequestSchema = schema_1.idParamSchema;
//# sourceMappingURL=offer.schema.js.map