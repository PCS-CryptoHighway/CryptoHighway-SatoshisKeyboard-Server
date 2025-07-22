import { Permission, Role, User } from '@prisma/client';
import { getRolePermissions, getUsersByRoleId } from './role.service';

export interface RoleIncludeMap {
  permissions: Permission[];
  users: User[];
}

export const roleIncludeFetchers = {
  permissions: async (role: Role): Promise<Permission[]> => {
    return await getRolePermissions(role.id);
  },
  users: async (role: Role): Promise<User[]> => {
    return await getUsersByRoleId(role.id);
  },
};
