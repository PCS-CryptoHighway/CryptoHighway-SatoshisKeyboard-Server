import prisma, { Tx } from '../../core/config/db';
import { validate } from '../../utils/validate';
import {
  addRolePermissionsCommandSchema,
  assignRoleCommandSchema,
  createRoleCommandSchema,
  deleteRolePermissionsCommandSchema,
  updateRoleCommandSchema,
} from './role.schema';
import {
  AddRolePermissionsCommand,
  AssignRoleCommand,
  CreateRoleCommand,
  DeleteRolePermissionsCommand,
  UpdateRoleCommand,
} from './role.types';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import { buildOrderBy, buildWhere } from '../../utils/filterParser';
import { ListItemRequest } from '../../core/types/schema';
import logger from '../../core/config/logger';
import { ListResult, PageResult } from '../../core/rest/result';
import { Role } from '@prisma/client';
import { ensurePermission } from '../../core/services/permission.service';

/** Rol oluşturma use-case'i. */
export const createRole = async (data: CreateRoleCommand) => {
  try {
    ensurePermission('role/CREATE', { allowRoles: ['ADMIN'] });
    logger.debug('role.create.start', { name: data?.name });
    validate(createRoleCommandSchema, data);
    const result = await prisma.role.create({
      data,
    });
    logger.info('role.create.success', { roleId: result.id });
    return result;
  } catch (error) {
    logger.error('role.create.failed', { error });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Role');
  }
};

/** Rol güncelleme use-case'i. */
export const updateRole = async (data: UpdateRoleCommand) => {
  try {
    ensurePermission('role/UPDATE', { allowRoles: ['ADMIN'] });
    logger.debug('role.update.start', { id: data?.id });
    validate(updateRoleCommandSchema, data);
    const result = await prisma.role.update({
      where: { id: data.id },
      data: data,
    });
    logger.info('role.update.success', { roleId: result.id });
    return result;
  } catch (error) {
    logger.error('role.update.failed', { error, id: data?.id });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Role');
  }
};

/** Rol silme use-case'i. */
export const deleteRole = async (id: string) => {
  try {
    ensurePermission('role/DELETE', { allowRoles: ['ADMIN'] });
    logger.debug('role.delete.start', { id });
    const result = await prisma.role.delete({
      where: { id },
    });
    logger.info('role.delete.success', { roleId: result.id });
  } catch (error) {
    logger.error('role.delete.failed', { error, id });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Role');
  }
};

/** Tekil rol sorgusu. */
export const getRole = async (id: string) => {
  try {
    ensurePermission('role/READ', { allowRoles: ['ADMIN'] });
    logger.debug('role.get.start', { id });
    const result = await prisma.role.findUnique({
      where: { id },
    });
    if (!result) throw new HttpError(404, `role with id: ${id} is not found`);
    return result;
  } catch (error) {
    logger.error('role.get.failed', { error, id });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Role');
  }
};

/** Rol listeleme. */
export const listRole = async (req: ListItemRequest) => {
  const { search, query, page, size, sort } = req.query;
  try {
    ensurePermission('role/QUERY', { allowRoles: ['ADMIN'] });
    logger.debug('role.list.start', { search, query, page, size, sort });
    const where = buildWhere({
      search,
      query,
      searchFields: ['name'],
    });
    const orderBy = buildOrderBy(sort);
    const isPaged = page !== undefined && size !== undefined;
    const [items, totalItems] = await Promise.all([
      prisma.role.findMany({
        where,
        orderBy,
        ...(isPaged ? { skip: (page! - 1) * size!, take: size! } : {}),
      }),
      prisma.role.count({ where }),
    ]);

    if (isPaged) {
      const safeSize = Math.max(size!, 1);
      const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));

      const pageResult: PageResult<Role> = {
        data: items,
        page: page!,
        size: safeSize,
        totalItems,
        totalPages,
        hasNextPage: page! < totalPages,
        hasPrevPage: page! > 1,
      };
      return pageResult;
    }

    const listResult: ListResult<Role> = {
      data: items,
      totalItems,
    };
    logger.info('role.list.success', { count: items.length, totalItems });
    return listResult;
  } catch (error) {
    logger.error('role.list.failed', { error });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Role');
  }
};

/** Role permission ekleme. */
export const addRolePermissions = async (data: AddRolePermissionsCommand) => {
  try {
    ensurePermission('role/CREATE', { allowRoles: ['ADMIN'] });
    logger.debug('rolePermission.add.start', {
      roleId: data?.roleId,
      count: data?.permissionIds?.length,
    });
    validate(addRolePermissionsCommandSchema, data);
    const { roleId, permissionIds } = data;
    const result = await prisma.rolePermission.createMany({
      data: permissionIds.map(permissionId => ({
        roleId,
        permissionId,
      })),
      skipDuplicates: true,
    });
    logger.info('rolePermission.add.success', { roleId, inserted: result.count });
    return result;
  } catch (error) {
    logger.error('rolePermission.add.failed', { error, roleId: data?.roleId });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'RolePermission');
  }
};

/** Role permission silme. */
export const deleteRolePermissions = async (data: DeleteRolePermissionsCommand) => {
  try {
    ensurePermission('role/DELETE', { allowRoles: ['ADMIN'] });
    logger.debug('rolePermission.delete.start', {
      roleId: data?.roleId,
      all: data?.all,
      count: data?.permissionIds?.length,
    });
    validate(deleteRolePermissionsCommandSchema, data);
    const { roleId, permissionIds, all } = data;

    if (all) {
      await prisma.rolePermission.deleteMany({
        where: { roleId },
      });
      logger.info('rolePermission.delete.all.success', { roleId });
      return;
    }
    if (permissionIds && permissionIds.length > 0) {
      const result = await prisma.rolePermission.deleteMany({
        where: {
          roleId,
          permissionId: { in: permissionIds },
        },
      });
      logger.info('rolePermission.delete.batch.success', { roleId, deleted: result.count });
      return result;
    }
    throw new HttpError(400, 'You must provide permissionIds or set all: true');
  } catch (error) {
    logger.error('rolePermission.delete.failed', { error, roleId: data?.roleId });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Role');
  }
};

export const getRolePermissions = async (roleId: string) => {
  try {
    ensurePermission('role/READ', { allowRoles: ['ADMIN'] });
    logger.debug('rolePermission.get.start', { roleId });
    const rolePermissions = await prisma.rolePermission.findMany({
      where: { roleId },
      include: { permission: true },
    });
    logger.info('rolePermission.get.success', { roleId, count: rolePermissions.length });
    return rolePermissions.map(rp => rp.permission);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'RolePermission');
  }
};

export const getRoleUsers = async (roleId: string) => {
  try {
    ensurePermission('role/READ', { allowRoles: ['ADMIN'] });
    logger.debug('roleUser.get.start', { roleId });
    const users = await prisma.userRole.findMany({
      where: { roleId },
      include: { user: true },
    });
    logger.info('roleUser.get.success', { roleId, count: users.length });
    return users.map(u => u.user);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'RolePermission');
  }
};

async function getRoleByName(db: Tx = prisma, name: string) {
  try {
    logger.debug('role.get.name.start', { name });
    const role = await db.role.findUnique({ where: { name } });
    if (!role) throw new HttpError(404, `role with name: ${name} is not found`);
    logger.info('role.get.name.success', { name, roleId: role.id });
    return role;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Role');
  }
}

export async function assignRole(data: AssignRoleCommand, db: Tx = prisma) {
  try {
    logger.debug('role.assign.start');
    const { roleName, assignedBy, userId } = validate(assignRoleCommandSchema, data);

    if (!(roleName === 'USER' && assignedBy === userId)) {
      ensurePermission('role/ASSIGN');
    }

    const role = await getRoleByName(db, roleName);

    const userRole = await db.userRole.upsert({
      where: { userId_roleId: { userId, roleId: role.id } }, // DİKKAT: role.id
      update: {},
      create: { userId, roleId: role.id, assignedBy, status: 'ACTIVE' },
      include: { role: true },
    });

    logger.info('role.assigned', { userId, roleName, roleId: role.id, assignedBy });
    return userRole;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Role');
  }
}
