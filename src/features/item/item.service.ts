import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { validate } from '../../utils/validate';
import { createItemCommandSchema, updateItemCommandSchema } from './item.schema';
import { CreateItemCommand, UpdateItemCommand } from './item.types';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import { buildOrderBy, buildWhere } from '../../utils/filterParser';
import { ListItemRequest } from '../../core/types/schema';
import { Item } from '@prisma/client';
import { ListResult, PageResult, Result } from '../../core/rest/result';

/** Item oluşturma use-case'i. */
export const createItem = async (data: CreateItemCommand) => {
  try {
    validate(createItemCommandSchema, data);
    const result = await prisma.item.create({
      data,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Item');
  }
};

/** Item güncelleme use-case'i. */
export const updateItem = async (data: UpdateItemCommand) => {
  try {
    validate(updateItemCommandSchema, data);
    const result = await prisma.item.update({
      where: { id: data.id },
      data,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Item');
  }
};

/** Item silme use-case'i. */
export const deleteItem = async (id: string) => {
  try {
    const result = await prisma.item.delete({ where: { id } });
    logger.info('ITEM Deleted -> ', result);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Item');
  }
};

/** Tekil item sorgusu. */
export const getItem = async (id: string) => {
  try {
    const result = await prisma.item.findUnique({
      where: { id },
    });
    if (!result) throw new HttpError(404, `item with id: ${id} is not found`);
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Item');
  }
};

/**
 * Item listeleme.
 * - `page` ve `size` sağlanırsa sayfalı sonuç döner, aksi halde basit liste.
 */
export const listItem = async (
  req: ListItemRequest,
): Promise<PageResult<Item> | ListResult<Item>> => {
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
      prisma.item.findMany({
        where,
        orderBy,
        ...(isPaged ? { skip: (page! - 1) * size!, take: size! } : {}),
      }),
      prisma.item.count({ where }),
    ]);

    if (isPaged) {
      const safeSize = Math.max(size!, 1);
      const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));

      const pageResult: PageResult<Item> = {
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

    const listResult: ListResult<Item> = {
      data: items,
      totalItems,
    };
    return listResult;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Item');
  }
};
