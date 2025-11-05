"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteRotationItemsCommandSchema = exports.deleteRotationItemsRequestSchema = exports.addRotationItemsCommandSchema = exports.addRotationItemsRequestSchema = exports.getRotationRequestSchema = exports.deleteRotationRequestSchema = exports.updateRotationCommandSchema = exports.updateRotationRequestSchema = exports.createRotationCommandSchema = exports.createRotationRequestSchema = void 0;
const zod_1 = require("zod");
const schema_1 = require("../../../core/types/schema");
/** Rotation oluşturma isteği/komutu şemaları. */
exports.createRotationRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        type: zod_1.z.enum(['WEEKLY', 'DAILY']),
        startsAt: zod_1.z.string().datetime(),
    }),
});
exports.createRotationCommandSchema = zod_1.z
    .object({
    type: zod_1.z.enum(['WEEKLY', 'DAILY']),
    startsAt: zod_1.z.string().datetime(),
    endsAt: zod_1.z.string().datetime(),
})
    .refine(data => new Date(data.startsAt) < new Date(data.endsAt), {
    message: 'startsAt must be before endsAt',
    path: ['startsAt'],
})
    .refine(data => {
    const start = new Date(data.startsAt);
    const end = new Date(data.endsAt);
    const diffMs = end.getTime() - start.getTime();
    const dayMs = 24 * 60 * 60 * 1000;
    if (data.type === 'DAILY')
        return diffMs === 1 * dayMs;
    if (data.type === 'WEEKLY')
        return diffMs === 7 * dayMs;
    return true;
}, {
    message: 'For DAILY: exactly 1 day; for WEEKLY: exactly 7 days.',
    path: ['endsAt'],
});
/** Rotation güncelleme isteği/komutu şemaları. */
exports.updateRotationRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        type: zod_1.z.enum(['WEEKLY', 'DAILY']).optional(),
        startsAt: zod_1.z.string().datetime().optional(),
        endsAt: zod_1.z.string().datetime().optional(),
    }),
    params: schema_1.idParamSchema.shape.params,
});
exports.updateRotationCommandSchema = zod_1.z
    .object({
    id: zod_1.z.string().min(1, 'ID is required'),
    type: zod_1.z.enum(['WEEKLY', 'DAILY']).optional(),
    startsAt: zod_1.z.string().datetime().optional(),
    endsAt: zod_1.z.string().datetime().optional(),
})
    .refine(data => {
    if (data.startsAt && data.endsAt) {
        return new Date(data.startsAt) < new Date(data.endsAt);
    }
    return true;
}, {
    message: 'startsAt must be before endsAt',
    path: ['startsAt'],
})
    .refine(data => {
    if (data.type && data.startsAt && data.endsAt) {
        const start = new Date(data.startsAt);
        const end = new Date(data.endsAt);
        const diffInMs = end.getTime() - start.getTime();
        const diffInDays = diffInMs / (1000 * 60 * 60 * 24);
        if (data.type === 'DAILY')
            return diffInDays === 1;
        if (data.type === 'WEEKLY')
            return diffInDays === 7;
    }
    return true;
}, {
    message: 'For DAILY type, the rotation must be exactly 1 day. For WEEKLY, it must be 7 days.',
    path: ['endsAt'],
});
exports.deleteRotationRequestSchema = schema_1.idParamSchema;
exports.getRotationRequestSchema = schema_1.idParamSchema;
/** Rotation'a item ekleme isteği/komutu şemaları. */
exports.addRotationItemsRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        items: zod_1.z
            .array(zod_1.z.object({
            itemId: zod_1.z.string().min(1, 'Item ID is required'),
            storeProductId: zod_1.z.string().min(1, 'Store Product Id is required'),
            stock: zod_1.z.number().int().nonnegative().optional(),
        }))
            .min(1, 'At least one item must be provided'),
    }),
    params: schema_1.idParamSchema.shape.params,
});
exports.addRotationItemsCommandSchema = zod_1.z.object({
    rotationId: zod_1.z.string().min(1, 'Rotation ID is required'),
    items: zod_1.z
        .array(zod_1.z.object({
        itemId: zod_1.z.string().min(1, 'Item ID is required'),
        storeProductId: zod_1.z.string().min(1, 'Store Product Id is required'),
        stock: zod_1.z.number().int().nonnegative().optional(),
    }))
        .min(1, 'At least one item must be provided'),
});
/** Rotation'dan item silme isteği/komutu şemaları. */
exports.deleteRotationItemsRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        itemIds: zod_1.z.array(zod_1.z.string().min(1, 'Item ID cannot be blank')).optional(),
        all: zod_1.z.boolean().optional(),
    }),
    params: schema_1.idParamSchema.shape.params,
});
exports.deleteRotationItemsCommandSchema = zod_1.z.object({
    rotationId: zod_1.z.string().min(1, 'Rotation ID is required'),
    itemIds: zod_1.z.array(zod_1.z.string().min(1, 'Item ID cannot be blank')).optional(),
    all: zod_1.z.boolean().optional(),
});
//# sourceMappingURL=caravan.rotation.schema.js.map