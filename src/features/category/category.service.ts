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

/** Kategori oluşturma use-case'i. */
export const createCategory = async (data: CreateCategoryCommand) => {
  try {
    validate(createCategoryCommandSchema, data);
    const result = await prisma.category.create({
      data,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Category');
  }
};

/** Kategori güncelleme use-case'i. */
export const updateCategory = async (data: UpdateCategoryCommand) => {
  try {
    validate(updateCategoryCommandSchema, data);
    const result = await prisma.category.update({
      where: { id: data.id },
      data,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Category');
  }
};

/** Kategori silme use-case'i. */
export const deleteCategory = async (id: string) => {
  try {
    const result = await prisma.category.delete({
      where: { id },
    });
    logger.info('CATEGORY Deleted -> ', result);
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Category');
  }
};

/** Tekil kategori sorgusu. */
export const getCategory = async (id: string) => {
  try {
    const result = await prisma.category.findUnique({
      where: { id },
    });
    if (!result) throw new HttpError(404, `Category with id: ${id} is not found`);
    return result;
  } catch (error) {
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
    return listResult;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Category');
  }
};

/** Kategoriye bağlı item'lar. */
export const getCategoryItems = async (id: string) => {
  try {
    const items = await prisma.item.findMany({
      where: { categoryId: id },
    });
    return items;
  } catch (error) {
    throw prismaProblems(error, 'CategoryItems');
  }
};
