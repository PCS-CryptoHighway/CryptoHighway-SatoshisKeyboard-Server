"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getConfigurationRequestSchema = exports.deleteConfigurationRequestSchema = exports.updateConfigurationCommandSchema = exports.updateConfigurationRequestSchema = exports.createConfigurationCommandSchema = exports.createConfigurationRequestSchema = exports.configSchemas = exports.exchangeOfferConfigSchema = exports.rotationConfigSchema = void 0;
const zod_1 = require("zod");
const schema_1 = require("../../core/types/schema");
const client_1 = require("@prisma/client");
/** Karavan rotasyonu yapılandırma şemaları. */
exports.rotationConfigSchema = zod_1.z.object({
    DAILY: zod_1.z.object({ startHour: zod_1.z.number(), durationDays: zod_1.z.literal(1) }),
    WEEKLY: zod_1.z.object({ startHour: zod_1.z.number(), durationDays: zod_1.z.literal(7) }),
});
const boundValueSchema = zod_1.z.union([zod_1.z.number().positive(), zod_1.z.literal('infinite')]);
const currencyBoundsSchema = zod_1.z
    .object({
    min: boundValueSchema.optional(),
    max: boundValueSchema.optional(),
})
    .refine(v => {
    if (typeof v.min === 'number' && typeof v.max === 'number') {
        return v.min <= v.max;
    }
    return true;
}, { message: 'For a currency, if both min and max are numbers, min must be ≤ max' });
const exchangeOfferBoundsSchema = zod_1.z.record(zod_1.z.nativeEnum(client_1.Currency), currencyBoundsSchema);
exports.exchangeOfferConfigSchema = zod_1.z.object({
    maxOpenPerUser: zod_1.z.number().int().positive(),
    bounds: exchangeOfferBoundsSchema.optional(),
});
exports.configSchemas = {
    'caravan.rotation': exports.rotationConfigSchema,
    'exchange.offer': exports.exchangeOfferConfigSchema,
};
exports.createConfigurationRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        key: zod_1.z.string().min(1, 'Configuration key is required'),
        data: zod_1.z.any(),
    }),
});
exports.createConfigurationCommandSchema = zod_1.z.object({
    key: zod_1.z.string().min(1, 'Configuration key is required'),
    data: zod_1.z.any(),
});
exports.updateConfigurationRequestSchema = zod_1.z.object({
    params: zod_1.z.object({
        id: zod_1.z.string().min(1, 'Configuration id is required'),
    }),
    body: zod_1.z.object({
        data: zod_1.z.any().optional(),
    }),
});
exports.updateConfigurationCommandSchema = zod_1.z.object({
    id: zod_1.z.string().min(1, 'Configuration key is required'),
    data: zod_1.z.any().optional(),
});
exports.deleteConfigurationRequestSchema = schema_1.idParamSchema;
exports.getConfigurationRequestSchema = schema_1.idParamSchema;
//# sourceMappingURL=configuration.schema.js.map