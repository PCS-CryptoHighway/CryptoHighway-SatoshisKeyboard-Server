"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getItemRequestSchema = exports.deleteItemRequestSchema = exports.updateItemCommandSchema = exports.updateItemRequestSchema = exports.createItemCommandSchema = exports.createItemRequestSchema = void 0;
const zod_1 = require("zod");
const schema_1 = require("../../core/types/schema");
/** Item oluşturma isteği şeması. */
exports.createItemRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        name: zod_1.z.string().min(1, 'Name is required.'),
        description: zod_1.z.string().min(1, 'Description is required'),
        status: zod_1.z.enum(['ACTIVE', 'INACTIVE']),
        imageUrl: zod_1.z.string().url('Image URL must be a valid URL.'),
        itemCode: zod_1.z.string().min(1, 'Item code is required'),
        gameId: zod_1.z.string().optional(),
        categoryId: zod_1.z.string().optional(),
        metadata: zod_1.z.record(zod_1.z.string(), zod_1.z.any()).optional(),
        consumable: zod_1.z.boolean().optional(),
    }),
});
/** Item oluşturma komutu şeması. */
exports.createItemCommandSchema = zod_1.z.object({
    name: zod_1.z.string().min(1, 'Name is required.'),
    description: zod_1.z.string().min(1, 'Description is required'),
    status: zod_1.z.enum(['ACTIVE', 'INACTIVE']),
    imageUrl: zod_1.z.string().url('Image URL must be a valid URL.'),
    itemCode: zod_1.z.string().min(1, 'Item code is required'),
    gameId: zod_1.z.string().optional(),
    categoryId: zod_1.z.string().optional(),
    metadata: zod_1.z.record(zod_1.z.string(), zod_1.z.any()).optional(),
    consumable: zod_1.z.boolean().optional(),
});
/** Item güncelleme isteği şeması. */
exports.updateItemRequestSchema = zod_1.z.object({
    body: zod_1.z
        .object({
        name: zod_1.z.string().min(1, 'Name is cannot blank.').optional(),
        description: zod_1.z.string().min(1, 'Description is required'),
        status: zod_1.z.enum(['ACTIVE', 'INACTIVE']).optional(),
        imageUrl: zod_1.z.string().url('Image URL must be a valid URL.').optional(),
        gameId: zod_1.z.string().optional(),
        categoryId: zod_1.z.string().optional(),
        metadata: zod_1.z.record(zod_1.z.string(), zod_1.z.any()).optional(),
        consumable: zod_1.z.boolean().optional(),
    })
        .strict(),
    params: schema_1.idParamSchema.shape.params,
});
/** Item güncelleme komutu şeması. */
exports.updateItemCommandSchema = zod_1.z.object({
    id: zod_1.z.string().min(1, 'ID is required'),
    name: zod_1.z.string().min(1, 'Name can not blank.').optional(),
    description: zod_1.z.string().min(1, 'Description can not blank').optional(),
    status: zod_1.z.enum(['ACTIVE', 'INACTIVE']).optional(),
    imageUrl: zod_1.z.string().url('Image URL must be a valid URL.').optional(),
    gameId: zod_1.z.string().optional(),
    categoryId: zod_1.z.string().optional(),
    metadata: zod_1.z.record(zod_1.z.string(), zod_1.z.any()).optional(),
    consumable: zod_1.z.boolean().optional(),
});
exports.deleteItemRequestSchema = schema_1.idParamSchema;
exports.getItemRequestSchema = schema_1.idParamSchema;
//# sourceMappingURL=item.schema.js.map