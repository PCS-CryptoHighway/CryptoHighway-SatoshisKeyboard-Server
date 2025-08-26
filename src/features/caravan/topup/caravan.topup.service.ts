import prisma from '../../../core/config/db';
import { HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import { CreateTopUpCommand, UpdateTopUpCommand } from './caravan.topup.types';
import { ListItemRequest } from '../../../core/types/schema';
import { createTopUpCommandSchema, updateTopUpCommandSchema } from './caravan.topup.schema';
import { buildOrderBy, buildWhere } from '../../../utils/filterParser';
import { ListResult, PageResult } from '../../../core/rest/result';
import { TopUp } from '@prisma/client';

/** TopUp oluşturma use-case'i. */
export const createTopUp = async (data: CreateTopUpCommand) => {
  try {
    createTopUpCommandSchema.parse(data);
    const topUp = await prisma.topUp.create({ data });
    return topUp;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'TopUp');
  }
};

/** TopUp güncelleme use-case'i. */
export const updateTopUp = async (data: UpdateTopUpCommand) => {
  try {
    updateTopUpCommandSchema.parse(data);
    const { id, ...updateData } = data;
    const topUp = await prisma.topUp.update({
      where: { id },
      data: updateData,
    });
    return topUp;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'TopUp');
  }
};

/** TopUp silme use-case'i. */
export const deleteTopUp = async (id: string) => {
  try {
    await prisma.topUp.delete({ where: { id } });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'TopUp');
  }
};

/** Tekil TopUp sorgusu. */
export const getTopUp = async (id: string) => {
  try {
    const topUp = await prisma.topUp.findUnique({ where: { id } });
    if (!topUp) throw new HttpError(404, `TopUp id:${id} not found`);
    return topUp;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'TopUp');
  }
};

/** TopUp listeleme. */
export const listTopUp = async (req: ListItemRequest) => {
  const { search, query, page = 1, size = 20, sort } = req.query;
  const where = buildWhere({
    search,
    query,
    searchFields: ['resourceName', 'action'],
  });
  const orderBy = buildOrderBy(sort);
  const isPaged = page !== undefined && size !== undefined;

  const [items, totalItems] = await Promise.all([
    prisma.topUp.findMany({
      where,
      orderBy,
      ...(isPaged ? { skip: (page! - 1) * size!, take: size! } : {}),
    }),
    prisma.topUp.count({ where }),
  ]);
  if (isPaged) {
    const safeSize = Math.max(size!, 1);
    const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));

    const pageResult: PageResult<TopUp> = {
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

  const listResult: ListResult<TopUp> = {
    data: items,
    totalItems,
  };
  return listResult;
};
