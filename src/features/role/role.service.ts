import prisma from '../../core/config/db';
import { validate } from '../../utils/validate';
import {
  addRolePermissionsCommandSchema,
  createRoleCommandSchema,
  deleteRolePermissionsCommandSchema,
  updateRoleCommandSchema,
} from './role.schema';
import {
  AddRolePermissionsCommand,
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

/** Rol oluşturma use-case'i. */
export const createRole = async (data: CreateRoleCommand) => {
  try {
    validate(createRoleCommandSchema, data);
    const result = await prisma.role.create({
      data,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Role');
  }
};

/** Rol güncelleme use-case'i. */
export const updateRole = async (data: UpdateRoleCommand) => {
  try {
    validate(updateRoleCommandSchema, data);
    const result = await prisma.role.update({
      where: { id: data.id },
      data: data,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Role');
  }
};

/** Rol silme use-case'i. */
export const deleteRole = async (id: string) => {
  try {
    const result = await prisma.role.delete({
      where: { id },
    });
    logger.info('ROLE DELETED -> ', result);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Role');
  }
};

/** Tekil rol sorgusu. */
export const getRole = async (id: string) => {
  try {
    const result = await prisma.role.findUnique({
      where: { id },
    });
    if (!result) throw new HttpError(404, `role with id: ${id} is not found`);
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Role');
  }
};

/** Rol listeleme. */
export const listRole = async (req: ListItemRequest) => {
  const { search, query, page, size, sort } = req.query;
  try {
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
    return listResult;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Role');
  }
};

/** Role permission ekleme. */
export const addRolePermissions = async (data: AddRolePermissionsCommand) => {
  try {
    validate(addRolePermissionsCommandSchema, data);
    const { roleId, permissionIds } = data;
    const result = await prisma.rolePermission.createMany({
      data: permissionIds.map(permissionId => ({
        roleId,
        permissionId,
      })),
      skipDuplicates: true,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'RolePermission');
  }
};

/** Role permission silme. */
export const deleteRolePermissions = async (data: DeleteRolePermissionsCommand) => {
  try {
    validate(deleteRolePermissionsCommandSchema, data);
    const { roleId, permissionIds, all } = data;

    if (all) {
      await prisma.rolePermission.deleteMany({
        where: { roleId },
      });
      return;
    }
    if (permissionIds && permissionIds.length > 0) {
      const result = await prisma.rolePermission.deleteMany({
        where: {
          roleId,
          permissionId: { in: permissionIds },
        },
      });
      return result;
    }
    throw new HttpError(400, 'You must provide permissionIds or set all: true');
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Role');
  }
};

// TODO: controller ve routerları yazılacak aşağıdaki 2 fonksiyonun

export const getRolePermissions = async (roleId: string) => {
  try {
    const rolePermissions = await prisma.rolePermission.findMany({
      where: { roleId },
      include: { permission: true },
    });
    return rolePermissions.map(rp => rp.permission);
  } catch (error) {
    throw prismaProblems(error, 'RolePermission');
  }
};

export const getRoleUsers = async (roleId: string) => {
  try {
    const users = await prisma.userRole.findMany({
      where: { roleId },
      include: { user: true },
    });
    return users.map(u => u.user);
  } catch (error) {
    throw prismaProblems(error, 'RolePermission');
  }
};
