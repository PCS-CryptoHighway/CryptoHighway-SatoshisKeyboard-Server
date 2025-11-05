"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCategoryRequestSchema = exports.deleteCategoryRequestSchema = exports.updateCategoryCommandSchema = exports.updateCategoryRequestSchema = exports.createCategoryCommandSchema = exports.createCategoryRequestSchema = void 0;
const zod_1 = require("zod");
const schema_1 = require("../../core/types/schema");
/** Kategori oluşturma isteği şeması. */
exports.createCategoryRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        name: zod_1.z.string().min(1, 'Name is required.'),
    }),
});
/** Kategori oluşturma komutu şeması. */
exports.createCategoryCommandSchema = zod_1.z.object({
    name: zod_1.z.string().min(1, 'Name is required.'),
});
/** Kategori güncelleme isteği şeması. */
exports.updateCategoryRequestSchema = zod_1.z.object({
    body: zod_1.z
        .object({
        name: zod_1.z.string().min(1, 'Name is required.').optional(),
    })
        .strict(),
    params: schema_1.idParamSchema.shape.params,
});
/** Kategori güncelleme komutu şeması. */
exports.updateCategoryCommandSchema = zod_1.z.object({
    id: zod_1.z.string().min(1, 'ID is required.'),
    name: zod_1.z.string().min(1, 'Name is required.').optional(),
});
exports.deleteCategoryRequestSchema = schema_1.idParamSchema;
exports.getCategoryRequestSchema = schema_1.idParamSchema;
//# sourceMappingURL=category.schema.js.map