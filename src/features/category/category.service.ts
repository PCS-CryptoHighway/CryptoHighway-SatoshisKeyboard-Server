import prisma from '../../core/config/db';
import { validate } from '../../utils/validate';
import { createCategoryCommandSchema, updateCategoryCommandSchema } from './category.schema';
import { CreateCategoryCommand, UpdateCategoryCommand } from './category.types';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import logger from '../../core/config/logger';
import { ListItemRequest } from '../../core/types/schema';
import { buildOrderBy, buildWhere } from '../../utils/filterParser';
import { ListResult, PageResult } from '../../core/rest/result';
import { Category } from '@prisma/client';
import { ensurePermission } from '../../core/services/permission.service';

/** Kategori oluşturma use-case'i. */
export const createCategory = async (data: CreateCategoryCommand) => {
  try {
    ensurePermission('category/CREATE', { allowRoles: ['ADMIN'] });
    logger.debug('category.create.start', { name: data.name });
    validate(createCategoryCommandSchema, data);
    const result = await prisma.category.create({
      data,
    });
    logger.info('category.create.success', { categoryId: result.id });
    return result;
  } catch (error) {
    logger.error('category.create.failed', { error });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Category');
  }
};

/** Kategori güncelleme use-case'i. */
export const updateCategory = async (data: UpdateCategoryCommand) => {
  try {
    ensurePermission('category/UPDATE', { allowRoles: ['ADMIN'] });

    logger.debug('category.update.start', { id: data.id });
    validate(updateCategoryCommandSchema, data);
    const result = await prisma.category.update({
      where: { id: data.id },
      data,
    });
    logger.info('category.update.success', { categoryId: result.id });
    return result;
  } catch (error) {
    logger.error('category.update.failed', { error, id: data.id });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Category');
  }
};

/** Kategori silme use-case'i. */
export const deleteCategory = async (id: string) => {
  try {
    ensurePermission('category/DELETE', { allowRoles: ['ADMIN'] });

    logger.debug('category.delete.start', { id });
    const result = await prisma.category.delete({
      where: { id },
    });
    logger.info('category.delete.success', { categoryId: result.id });
    return result;
  } catch (error) {
    logger.error('category.delete.failed', { error, id });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Category');
  }
};

/** Tekil kategori sorgusu. */
export const getCategory = async (id: string) => {
  try {
    ensurePermission('category/READ', { allowRoles: ['ADMIN', 'USER'] });
    logger.debug('category.get.start', { id });
    const result = await prisma.category.findUnique({
      where: { id },
    });
    if (!result) throw new HttpError(404, `Category with id: ${id} is not found`);
    return result;
  } catch (error) {
    logger.error('category.get.failed', { error, id });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Category');
  }
};

/**
 * Kategori listeleme.
 * - `page` ve `size` sağlanırsa sayfalı sonuç döner, aksi halde basit liste.
 */
export const listCategory = async (req: ListItemRequest) => {
  const { search, query, page, size, sort } = req.query;
  try {
    ensurePermission('category/QUERY', { allowRoles: ['ADMIN', 'USER'] });
    logger.debug('category.list.start', { search, query, page, size, sort });
    const where = buildWhere({
      search,
      query,
      searchFields: ['name'],
    });
    const orderBy = buildOrderBy(sort);
    const isPaged = page !== undefined && size !== undefined;

    const [items, totalItems] = await Promise.all([
      prisma.category.findMany({
        where,
        orderBy,
        ...(isPaged ? { skip: (page! - 1) * size!, take: size! } : {}),
      }),
      prisma.category.count({ where }),
    ]);

    if (isPaged) {
      const safeSize = Math.max(size!, 1);
      const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));

      const pageResult: PageResult<Category> = {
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

    const listResult: ListResult<Category> = {
      data: items,
      totalItems,
    };
    logger.info('category.list.success', { count: items.length, totalItems });
    return listResult;
  } catch (error) {
    logger.error('category.list.failed', { error });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Category');
  }
};

/** Kategoriye bağlı item'lar. */
export const getCategoryItems = async (id: string) => {
  try {
    ensurePermission('category/GET_ITEMS', { allowRoles: ['ADMIN', 'USER'] });

    logger.debug('category.items.start', { id });
    const items = await prisma.item.findMany({
      where: { categoryId: id },
    });
    logger.info('category.items.success', { id, count: items.length });
    return items;
  } catch (error) {
    throw prismaProblems(error, 'CategoryItems');
  }
};
