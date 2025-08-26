import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import { CreatePermissionCommand, UpdatePermissionCommand } from './permission.types';
import { ListItemRequest } from '../../core/types/schema';
import { createPermissionCommandSchema, updatePermissionCommandSchema } from './permission.schema';
import { buildOrderBy, buildWhere } from '../../utils/filterParser';
import { ListResult, PageResult } from '../../core/rest/result';
import { Permission } from '@prisma/client';

/** Permission oluşturma use-case'i. */
export const createPermission = async (data: CreatePermissionCommand) => {
  try {
    createPermissionCommandSchema.parse(data);
    const permission = await prisma.permission.create({ data });
    return permission;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Permission');
  }
};

/** Permission güncelleme use-case'i. */
export const updatePermission = async (data: UpdatePermissionCommand) => {
  try {
    updatePermissionCommandSchema.parse(data);
    const { id, ...updateData } = data;
    const permission = await prisma.permission.update({
      where: { id },
      data: updateData,
    });
    return permission;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Permission');
  }
};

/** Permission silme use-case'i. */
export const deletePermission = async (id: string) => {
  try {
    await prisma.permission.delete({ where: { id } });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Permission');
  }
};

/** Tekil permission sorgusu. */
export const getPermission = async (id: string) => {
  try {
    const permission = await prisma.permission.findUnique({ where: { id } });
    if (!permission) throw new HttpError(404, `Permission id:${id} not found`);
    return permission;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Permission');
  }
};

/** Permission listeleme. */
export const listPermission = async (req: ListItemRequest) => {
  const { search, query, page, size, sort } = req.query;
  const where = buildWhere({
    search,
    query,
    searchFields: ['resourceName', 'action'],
  });
  const orderBy = buildOrderBy(sort);
  const isPaged = page !== undefined && size !== undefined;
  const [items, totalItems] = await Promise.all([
    prisma.permission.findMany({
      where,
      orderBy,
      ...(isPaged ? { skip: (page! - 1) * size!, take: size! } : {}),
    }),
    prisma.permission.count({ where }),
  ]);
  if (isPaged) {
    const safeSize = Math.max(size!, 1);
    const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));

    const pageResult: PageResult<Permission> = {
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

  const listResult: ListResult<Permission> = {
    data: items,
    totalItems,
  };
  return listResult;
};
