"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.removeRoleCommandSchema = exports.removeRoleRequestSchema = exports.assignRoleCommandSchema = exports.assignRoleRequestSchema = exports.deleteRolePermissionsCommandSchema = exports.deleteRolePermissionsRequestSchema = exports.addRolePermissionsCommandSchema = exports.addRolePermissionsRequestSchema = exports.getRoleRequestSchema = exports.deleteRoleRequestSchema = exports.updateRoleCommandSchema = exports.updateRoleRequestSchema = exports.createRoleCommandSchema = exports.createRoleRequestSchema = void 0;
const zod_1 = require("zod");
const schema_1 = require("../../core/types/schema");
/** Rol oluşturma isteği/komutu şemaları. */
exports.createRoleRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        name: zod_1.z.string().min(1, 'Name is required'),
        status: zod_1.z.enum(['ACTIVE', 'INACTIVE']),
    }),
});
exports.createRoleCommandSchema = zod_1.z.object({
    name: zod_1.z.string().min(1, 'Name is required'),
    status: zod_1.z.enum(['ACTIVE', 'INACTIVE']),
});
/** Rol güncelleme isteği/komutu şemaları. */
exports.updateRoleRequestSchema = zod_1.z.object({
    body: zod_1.z
        .object({
        name: zod_1.z.string().min(1, 'Name is required').optional(),
        status: zod_1.z.enum(['ACTIVE', 'INACTIVE']).optional(),
    })
        .strict(),
    params: schema_1.idParamSchema.shape.params,
});
exports.updateRoleCommandSchema = zod_1.z.object({
    id: zod_1.z.string().min(1, 'ID is required'),
    name: zod_1.z.string().min(1, 'Name is required').optional(),
    status: zod_1.z.enum(['ACTIVE', 'INACTIVE']).optional(),
});
exports.deleteRoleRequestSchema = schema_1.idParamSchema;
exports.getRoleRequestSchema = schema_1.idParamSchema;
exports.addRolePermissionsRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        permissionIds: zod_1.z
            .array(zod_1.z.string().min(1, 'Permission ID cannot be blank'))
            .min(1, 'At least one permission ID must be provided'),
    }),
    params: zod_1.z.object({
        id: zod_1.z.string().min(1, 'Role ID is required'),
    }),
});
exports.addRolePermissionsCommandSchema = zod_1.z.object({
    roleId: zod_1.z.string().min(1, 'Role ID is required'),
    permissionIds: zod_1.z
        .array(zod_1.z.string().min(1, 'Permission ID cannot be blank'))
        .min(1, 'At least one permission ID must be provided'),
});
exports.deleteRolePermissionsRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        permissionIds: zod_1.z.array(zod_1.z.string().min(1, 'Permission ID cannot be blank')).optional(),
        all: zod_1.z.boolean().optional(),
    }),
    params: zod_1.z.object({
        id: zod_1.z.string().min(1, 'Role ID is required'),
    }),
});
exports.deleteRolePermissionsCommandSchema = zod_1.z.object({
    roleId: zod_1.z.string().min(1, 'Role ID is required'),
    permissionIds: zod_1.z.array(zod_1.z.string().min(1, 'Permission ID cannot be blank')).optional(),
    all: zod_1.z.boolean().optional(),
});
exports.assignRoleRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        roleName: zod_1.z.string().min(1, 'role name is required'),
        userId: zod_1.z.string().min(1, 'user id is required'),
    }),
});
exports.assignRoleCommandSchema = zod_1.z.object({
    roleName: zod_1.z.string().min(1, 'role name is required'),
    userId: zod_1.z.string().min(1, 'user id is required'),
    assignedBy: zod_1.z.string().min(1, 'user id is required'),
});
exports.removeRoleRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        roleName: zod_1.z.string().min(1, 'role name is required'),
        userId: zod_1.z.string().min(1, 'user id is required'),
    }),
});
exports.removeRoleCommandSchema = zod_1.z.object({
    roleName: zod_1.z.string().min(1, 'role name is required'),
    userId: zod_1.z.string().min(1, 'user id is required'),
});
//# sourceMappingURL=role.schema.js.map