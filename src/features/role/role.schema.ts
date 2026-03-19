import { z } from 'zod';
import { idParamSchema } from '../../core/types/schema';

/** Rol oluşturma isteği/komutu şemaları. */
export const createRoleRequestSchema = z.object({
  body: z.object({
    name: z.string().min(1, 'Name is required'),
    status: z.enum(['ACTIVE', 'INACTIVE']),
  }),
});

export const createRoleCommandSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  status: z.enum(['ACTIVE', 'INACTIVE']),
});

/** Rol güncelleme isteği/komutu şemaları. */
export const updateRoleRequestSchema = z.object({
  body: z
    .object({
      name: z.string().min(1, 'Name is required').optional(),
      status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
    })
    .strict(),
  params: idParamSchema.shape.params,
});

export const updateRoleCommandSchema = z.object({
  id: z.string().min(1, 'ID is required'),
  name: z.string().min(1, 'Name is required').optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

export const deleteRoleRequestSchema = idParamSchema;

export const getRoleRequestSchema = idParamSchema;

export const addRolePermissionsRequestSchema = z.object({
  body: z.object({
    permissionIds: z
      .array(z.string().min(1, 'Permission ID cannot be blank'))
      .min(1, 'At least one permission ID must be provided'),
  }),
  params: z.object({
    id: z.string().min(1, 'Role ID is required'),
  }),
});

export const addRolePermissionsCommandSchema = z.object({
  roleId: z.string().min(1, 'Role ID is required'),
  permissionIds: z
    .array(z.string().min(1, 'Permission ID cannot be blank'))
    .min(1, 'At least one permission ID must be provided'),
});

export const deleteRolePermissionsRequestSchema = z.object({
  body: z.object({
    permissionIds: z.array(z.string().min(1, 'Permission ID cannot be blank')).optional(),
    all: z.boolean().optional(),
  }),
  params: z.object({
    id: z.string().min(1, 'Role ID is required'),
  }),
});

export const deleteRolePermissionsCommandSchema = z.object({
  roleId: z.string().min(1, 'Role ID is required'),
  permissionIds: z.array(z.string().min(1, 'Permission ID cannot be blank')).optional(),
  all: z.boolean().optional(),
});

export const assignRoleRequestSchema = z.object({
  body: z.object({
    roleName: z.string().min(1, 'role name is required'),
    userId: z.string().min(1, 'user id is required'),
  }),
});

export const assignRoleCommandSchema = z.object({
  roleName: z.string().min(1, 'role name is required'),
  userId: z.string().min(1, 'user id is required'),
  assignedBy: z.string().min(1, 'user id is required'),
});

export const removeRoleRequestSchema = z.object({
  body: z.object({
    roleName: z.string().min(1, 'role name is required'),
    userId: z.string().min(1, 'user id is required'),
  }),
});

export const removeRoleCommandSchema = z.object({
  roleName: z.string().min(1, 'role name is required'),
  userId: z.string().min(1, 'user id is required'),
});
