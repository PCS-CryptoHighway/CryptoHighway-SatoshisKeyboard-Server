import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import { CreatePermissionCommand, UpdatePermissionCommand } from './permission.types';
import { ListItemRequest } from '../../core/types/schema';
import { createPermissionCommandSchema, updatePermissionCommandSchema } from './permission.schema';
import { buildOrderBy, buildWhere } from '../../utils/filterParser';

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

export const deletePermission = async (id: string) => {
  try {
    const permission = await prisma.permission.delete({ where: { id } });
    return permission;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Permission');
  }
};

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

export const listPermission = async (req: ListItemRequest) => {
  const { search, query, page = 1, size = 20, sort } = req.query;
  const where = buildWhere({
    search,
    query,
    searchFields: ['resourceName', 'action'],
  });
  const orderBy = buildOrderBy(sort);
  const [items, totalItems] = await Promise.all([
    prisma.permission.findMany({
      where,
      orderBy,
      skip: (page - 1) * size,
      take: size,
    }),
    prisma.permission.count({ where }),
  ]);
  const totalPages = Math.ceil(totalItems / size);

  return {
    data: items,
    page,
    size,
    totalItems,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
  };
};
