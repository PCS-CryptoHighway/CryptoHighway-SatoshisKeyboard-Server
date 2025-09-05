import { z } from 'zod';
import {
  addRolePermissionsCommandSchema,
  addRolePermissionsRequestSchema,
  assignRoleCommandSchema,
  assignRoleRequestSchema,
  createRoleCommandSchema,
  createRoleRequestSchema,
  deleteRolePermissionsCommandSchema,
  deleteRolePermissionsRequestSchema,
  deleteRoleRequestSchema,
  getRoleRequestSchema,
  updateRoleCommandSchema,
  updateRoleRequestSchema,
} from './role.schema';

export interface Permission {
  resourceName: string;
  action: string;
}

export type CreateRoleRequest = z.infer<typeof createRoleRequestSchema>;
export type CreateRoleCommand = z.infer<typeof createRoleCommandSchema>;

export type UpdateRoleRequest = z.infer<typeof updateRoleRequestSchema>;
export type UpdateRoleCommand = z.infer<typeof updateRoleCommandSchema>;

export type DeleteRoleRequest = z.infer<typeof deleteRoleRequestSchema>;
export type GetRoleRequest = z.infer<typeof getRoleRequestSchema>;

export type AddRolePermissionsRequest = z.infer<typeof addRolePermissionsRequestSchema>;
export type AddRolePermissionsCommand = z.infer<typeof addRolePermissionsCommandSchema>;

export type DeleteRolePermissionsRequest = z.infer<typeof deleteRolePermissionsRequestSchema>;
export type DeleteRolePermissionsCommand = z.infer<typeof deleteRolePermissionsCommandSchema>;

export type AssignRoleRequest = z.infer<typeof assignRoleRequestSchema>;
export type AssignRoleCommand = z.infer<typeof assignRoleCommandSchema>;
