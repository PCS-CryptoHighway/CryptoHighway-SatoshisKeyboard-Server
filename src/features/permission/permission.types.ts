import { z } from 'zod';
import {
  createPermissionCommandSchema,
  createPermissionRequestSchema,
  updatePermissionCommandSchema,
  updatePermissionRequestSchema,
  permissionIdParamSchema,
} from './permission.schema';

export type CreatePermissionRequest = z.infer<typeof createPermissionRequestSchema>;
export type UpdatePermissionRequest = z.infer<typeof updatePermissionRequestSchema>;
export type DeletePermissionRequest = z.infer<typeof permissionIdParamSchema>;
export type GetPermissionRequest = z.infer<typeof permissionIdParamSchema>;

export type CreatePermissionCommand = z.infer<typeof createPermissionCommandSchema>;
export type UpdatePermissionCommand = z.infer<typeof updatePermissionCommandSchema>;

export type Permission = {
  id: string;
  resourceName: string;
  action: string;
  createdAt: Date;
  updatedAt: Date;
};
