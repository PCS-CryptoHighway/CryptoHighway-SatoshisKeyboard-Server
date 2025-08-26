import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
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
    logger.debug('permission.create.start', {
      resourceName: data.resourceName,
      action: data.action,
    });
    createPermissionCommandSchema.parse(data);
    const permission = await prisma.permission.create({ data });
    logger.info('permission.create.success', { id: permission.id });
    return permission;
  } catch (error) {
    logger.error('permission.create.failed', { error });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Permission');
  }
};

/** Permission güncelleme use-case'i. */
export const updatePermission = async (data: UpdatePermissionCommand) => {
  try {
    logger.debug('permission.update.start', { id: data.id });
    updatePermissionCommandSchema.parse(data);
    const { id, ...updateData } = data;
    const permission = await prisma.permission.update({
      where: { id },
      data: updateData,
    });
    logger.info('permission.update.success', { id: permission.id });
    return permission;
  } catch (error) {
    logger.error('permission.update.failed', { error, id: data.id });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Permission');
  }
};

/** Permission silme use-case'i. */
export const deletePermission = async (id: string) => {
  try {
    logger.debug('permission.delete.start', { id });
    await prisma.permission.delete({ where: { id } });
    logger.info('permission.delete.success', { id });
  } catch (error) {
    logger.error('permission.delete.failed', { error, id });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Permission');
  }
};

/** Tekil permission sorgusu. */
export const getPermission = async (id: string) => {
  try {
    logger.debug('permission.get.start', { id });
    const permission = await prisma.permission.findUnique({ where: { id } });
    if (!permission) throw new HttpError(404, `Permission id:${id} not found`);
    return permission;
  } catch (error) {
    logger.error('permission.get.failed', { error, id });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Permission');
  }
};

/** Permission listeleme. */
export const listPermission = async (req: ListItemRequest) => {
  const { search, query, page, size, sort } = req.query;
  logger.debug('permission.list.start', { search, query, page, size, sort });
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
  logger.info('permission.list.success', { count: items.length, totalItems });
  return listResult;
};
