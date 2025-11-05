"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getTopUpRequestSchema = exports.deleteTopUpRequestSchema = exports.updateTopUpCommandSchema = exports.updateTopUpRequestSchema = exports.createTopUpCommandSchema = exports.createTopUpRequestSchema = void 0;
const zod_1 = require("zod");
const schema_1 = require("../../../core/types/schema");
const library_1 = require("@prisma/client/runtime/library");
/** TopUp oluşturma isteği/komutu şemaları. */
exports.createTopUpRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        storeProductId: zod_1.z.string().min(1, 'storeProductId is required'),
        currency: zod_1.z
            .string({ required_error: 'currency is required' })
            .length(3, 'currency must be a 3-character code'),
        amount: zod_1.z
            .string({ required_error: 'amount is required' })
            .min(1, 'amount cannot be empty')
            .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
            message: 'amount must be a string representing a positive number',
        }),
    }),
});
exports.createTopUpCommandSchema = exports.createTopUpRequestSchema.shape.body.transform(data => ({
    ...data,
    amount: new library_1.Decimal(data.amount),
}));
/** TopUp güncelleme isteği/komutu şemaları. */
exports.updateTopUpRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        currency: zod_1.z.string().length(3, 'currency must be a 3-character code').optional(),
        amount: zod_1.z
            .string()
            .min(1)
            .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
            message: 'amount must be a string representing a positive number',
        })
            .optional(),
    }),
    params: schema_1.idParamSchema.shape.params,
});
exports.updateTopUpCommandSchema = zod_1.z
    .object({
    id: zod_1.z.string().min(1, 'id is required'),
    ...exports.updateTopUpRequestSchema.shape.body.shape,
})
    .transform(data => ({
    ...data,
    amount: data.amount ? new library_1.Decimal(data.amount) : undefined,
}));
exports.deleteTopUpRequestSchema = schema_1.idParamSchema;
exports.getTopUpRequestSchema = schema_1.idParamSchema;
//# sourceMappingURL=caravan.topup.schema.js.map