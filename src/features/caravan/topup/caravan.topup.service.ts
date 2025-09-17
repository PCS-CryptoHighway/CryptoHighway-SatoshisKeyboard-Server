import prisma from '../../../core/config/db';
import logger from '../../../core/config/logger';
import { ErrorCode, HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import { CreateTopUpCommand, UpdateTopUpCommand } from './caravan.topup.types';
import { ListItemRequest } from '../../../core/types/schema';
import { createTopUpCommandSchema, updateTopUpCommandSchema } from './caravan.topup.schema';
import { buildOrderBy, buildWhere } from '../../../utils/filterParser';
import { ListResult, PageResult } from '../../../core/rest/result';
import { TopUp } from '@prisma/client';
import { ensurePermission } from '../../../core/services/permission.service';

/** TopUp oluşturma use-case'i. */
export const createTopUp = async (data: CreateTopUpCommand) => {
  try {
    ensurePermission('topup/CREATE', { allowRoles: ['ADMIN'] });
    logger.debug('topup.create.start', { data });
    createTopUpCommandSchema.parse(data);
    const topUp = await prisma.topUp.create({ data });
    logger.info('topup.create.success', { id: topUp.id });
    return topUp;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'TopUp');
  }
};

/** TopUp güncelleme use-case'i. */
export const updateTopUp = async (data: UpdateTopUpCommand) => {
  try {
    ensurePermission('topup/UPDATE', { allowRoles: ['ADMIN'] });

    logger.debug('topup.update.start', { id: data.id });
    updateTopUpCommandSchema.parse(data);
    const { id, ...updateData } = data;
    const topUp = await prisma.topUp.update({
      where: { id },
      data: updateData,
    });
    logger.info('topup.update.success', { id: topUp.id });
    return topUp;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'TopUp');
  }
};

/** TopUp silme use-case'i. */
export const deleteTopUp = async (id: string) => {
  try {
    ensurePermission('topup/DELETE', { allowRoles: ['ADMIN'] });

    logger.debug('topup.delete.start', { id });
    await prisma.topUp.delete({ where: { id } });
    logger.info('topup.delete.success', { id });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'TopUp');
  }
};

/** Tekil TopUp sorgusu. */
export const getTopUp = async (id: string) => {
  try {
    ensurePermission('topup/READ', { allowRoles: ['ADMIN', 'USER'] });
    logger.debug('topup.get.start', { id });
    const topUp = await prisma.topUp.findUnique({ where: { id } });
    if (!topUp)
      throw new HttpError(404, `TopUp id:${id} not found`, undefined, ErrorCode.ENTITY_NOT_FOUND);
    return topUp;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'TopUp');
  }
};

/** TopUp listeleme. */
export const listTopUp = async (req: ListItemRequest) => {
  try {
    ensurePermission('topup/QUERY', { allowRoles: ['ADMIN', 'USER'] });
    const { search, query, page, size, sort } = req.query;
    logger.debug('topup.list.start', { search, query, page, size, sort });
    const where = buildWhere({
      search,
      query,
      searchFields: ['toCurrency'],
    });
    const orderBy = buildOrderBy(sort, 'toAmount');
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
    logger.info('topup.list.success', { count: items.length, totalItems });
    return listResult;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'TopUp');
  }
};
