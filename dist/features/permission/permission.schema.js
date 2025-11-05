"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.permissionIdParamSchema = exports.updatePermissionCommandSchema = exports.updatePermissionRequestSchema = exports.createPermissionCommandSchema = exports.createPermissionRequestSchema = void 0;
const zod_1 = require("zod");
const schema_1 = require("../../core/types/schema");
/** Permission oluşturma isteği/komutu şemaları. */
exports.createPermissionRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        resourceName: zod_1.z.string().min(1, 'Resource Name is required'),
        action: zod_1.z.string().min(1, 'Action is required'),
    }),
});
exports.createPermissionCommandSchema = zod_1.z.object({
    resourceName: zod_1.z.string().min(1, 'Resource Name is required'),
    action: zod_1.z.string().min(1, 'Action is required'),
});
/** Permission güncelleme isteği/komutu şemaları. */
exports.updatePermissionRequestSchema = zod_1.z.object({
    body: zod_1.z
        .object({
        resourceName: zod_1.z.string().min(1).optional(),
        action: zod_1.z.string().min(1).optional(),
    })
        .strict(),
    params: schema_1.idParamSchema.shape.params,
});
exports.updatePermissionCommandSchema = zod_1.z.object({
    id: zod_1.z.string().min(1, 'ID is required'),
    resourceName: zod_1.z.string().min(1).optional(),
    action: zod_1.z.string().min(1).optional(),
});
exports.permissionIdParamSchema = schema_1.idParamSchema;
//# sourceMappingURL=permission.schema.js.map