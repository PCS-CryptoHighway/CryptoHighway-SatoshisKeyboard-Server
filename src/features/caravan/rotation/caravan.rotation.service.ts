import prisma from '../../../core/config/db';
import { validate } from '../../../utils/validate';
import {
  addRotationItemsCommandSchema,
  createRotationCommandSchema,
  deleteRotationItemsCommandSchema,
  updateRotationCommandSchema,
} from './caravan.rotation.schema';
import {
  AddRotationItemsCommand,
  CaravanRotationItemModel,
  CreateRotationCommand,
  DeleteRotationItemsCommand,
  RotationEntity,
  UpdateRotationCommand,
} from './caravan.rotation.types';
import { HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import { buildOrderBy, buildWhere } from '../../../utils/filterParser';
import { ListItemRequest } from '../../../core/types/schema';
import logger from '../../../core/config/logger';
import { rulesService } from '../../../core/services/rules.service';
import { toEntity, toUpdate } from './caravan.rotation.mapper';
import { ListResult, PageResult } from '../../../core/rest/result';
import { CaravanRotation } from '@prisma/client';
import { toCaravanRotationItemModelList } from './caravan.rotation.mapper';

/** Rotation oluşturma use-case'i. Çakışma kuralları uygulanır. */
export const createRotation = async (data: CreateRotationCommand) => {
  try {
    const parsed = validate(createRotationCommandSchema, data);
    const entity = toEntity(parsed);
    const [ok, err] = await rulesService.runRules<RotationEntity>(
      'caravan.rotation.create',
      entity,
    );
    if (!ok) throw err ?? new HttpError(409, 'Rotation overlaps existing rotation');
    const result = await prisma.caravanRotation.create({ data: entity });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Rotation');
  }
};

/** Rotation güncelleme use-case'i. */
export const updateRotation = async (data: UpdateRotationCommand) => {
  try {
    const parsed = validate(updateRotationCommandSchema, data);
    const existing = await prisma.caravanRotation.findUnique({ where: { id: data.id } });
    if (!existing) throw new HttpError(404, `Rotation with id: ${data.id} is not found`);
    const entity = toUpdate(parsed, existing);
    const [ok, err] = await rulesService.runRules<RotationEntity>(
      'caravan.rotation.update',
      entity,
    );
    if (!ok) throw err ?? new HttpError(409, 'Rotation overlaps another rotation');

    const result = await prisma.caravanRotation.update({
      where: { id: data.id },
      data: parsed,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Rotation');
  }
};

/** Rotation silme use-case'i. */
export const deleteRotation = async (id: string) => {
  try {
    const result = await prisma.caravanRotation.delete({
      where: { id },
    });
    logger.info('Rotation DELETED -> ', result);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Rotation');
  }
};

/** Tekil rotation sorgusu. */
export const getRotation = async (id: string) => {
  try {
    const result = await prisma.caravanRotation.findUnique({
      where: { id },
    });
    if (!result) throw new HttpError(404, `Rotation with id: ${id} is not found`);
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Rotation');
  }
};

/** Rotation listeleme. */
export const listRotation = async (req: ListItemRequest) => {
  const { search, query, page, size, sort } = req.query;
  try {
    const where = buildWhere({
      search,
      query,
      searchFields: ['type'],
    });
    const orderBy = buildOrderBy(sort, 'startsAt');
    const isPaged = page !== undefined && size !== undefined;

    const [items, totalItems] = await Promise.all([
      prisma.caravanRotation.findMany({
        where,
        orderBy,
        ...(isPaged ? { skip: (page! - 1) * size!, take: size! } : {}),
      }),
      prisma.caravanRotation.count({ where }),
    ]);
    if (isPaged) {
      const safeSize = Math.max(size!, 1);
      const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));

      const pageResult: PageResult<CaravanRotation> = {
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

    const listResult: ListResult<CaravanRotation> = {
      data: items,
      totalItems,
    };
    return listResult;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Rotation');
  }
};

/** Rotation'a item ekleme. */
export const addRotationItems = async (data: AddRotationItemsCommand) => {
  try {
    const parsed = validate(addRotationItemsCommandSchema, data);
    const { rotationId, items } = parsed;
    const result = await prisma.caravanRotationItem.createMany({
      data: items.map(item => ({
        rotationId,
        ...item,
      })),
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'caravanRotationItem');
  }
};

/** Rotation'dan item silme. */
export const deleteRotationItems = async (data: DeleteRotationItemsCommand) => {
  try {
    const parsed = validate(deleteRotationItemsCommandSchema, data);
    const { rotationId, itemIds, all } = parsed;

    if (all) {
      await prisma.caravanRotationItem.deleteMany({
        where: { rotationId },
      });
      return;
    }
    if (itemIds && itemIds.length > 0) {
      const result = await prisma.caravanRotationItem.deleteMany({
        where: {
          rotationId,
          itemId: { in: itemIds },
        },
      });
      return result;
    }
    throw new HttpError(400, 'You must provide itemIds or set all: true');
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Rotation');
  }
};

/** Aktif rotation'ı getirir ve item'larını modeller. */
export const getCurrentRotation = async (req: ListItemRequest) => {
  const now = new Date();
  try {
    const result = await prisma.caravanRotation.findFirst({
      where: {
        startsAt: { lte: now },
        endsAt: { gte: now },
      },
      orderBy: {
        startsAt: 'desc',
      },
    });
    if (!result) {
      throw new HttpError(404, 'No active rotation found');
    }
    return await getRotationItems(req, result.id);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Rotation');
  }
};

/** Rotation için item listeleme (paged/list) ve modele dönüştürme. */
export const getRotationItems = async (
  req: ListItemRequest,
  rotationId: string,
): Promise<PageResult<CaravanRotationItemModel> | ListResult<CaravanRotationItemModel>> => {
  const { page, size, sort } = req.query;
  try {
    const orderBy = buildOrderBy(sort, 'id');
    const isPaged = page !== undefined && size !== undefined;

    const [rows, totalItems] = await Promise.all([
      prisma.caravanRotationItem.findMany({
        where: { rotationId },
        orderBy,
        ...(isPaged ? { skip: (page! - 1) * size!, take: size! } : {}),
        include: {
          Item: { include: { category: true } },
          StoreProduct: true,
        },
      }),
      prisma.caravanRotationItem.count({ where: { rotationId } }),
    ]);

    const items = toCaravanRotationItemModelList(rows);

    if (isPaged) {
      const safeSize = Math.max(size!, 1);
      const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));

      const pageResult: PageResult<CaravanRotationItemModel> = {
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

    const listResult: ListResult<CaravanRotationItemModel> = {
      data: items,
      totalItems,
    };
    return listResult;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error as any, 'caravanRotationItem');
  }
};
