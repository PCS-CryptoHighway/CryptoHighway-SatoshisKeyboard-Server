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
import { ErrorCode, HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import { buildOrderBy, buildWhere } from '../../../utils/filterParser';
import { ListItemRequest } from '../../../core/types/schema';
import logger from '../../../core/config/logger';
import { rulesService } from '../../../core/services/rules.service';
import { toEntity, toUpdate } from './caravan.rotation.mapper';
import { ListResult, PageResult } from '../../../core/rest/result';
import { CaravanRotation } from '@prisma/client';
import { toCaravanRotationItemModelList } from './caravan.rotation.mapper';
import { ensurePermission } from '../../../core/services/permission.service';

/** Rotation oluşturma use-case'i. Çakışma kuralları uygulanır. */
export const createRotation = async (data: CreateRotationCommand) => {
  try {
    ensurePermission('rotation/CREATE', { allowRoles: ['ADMIN'] });
    logger.debug('caravan.rotation.create.start', {
      type: data.type,
      startsAt: data.startsAt,
      endsAt: data.endsAt,
    });
    const parsed = validate(createRotationCommandSchema, data);
    const entity = toEntity(parsed);
    const [ok, err] = await rulesService.runRules<RotationEntity>(
      'caravan.rotation.create',
      entity,
    );
    if (!ok)
      throw (
        err ??
        new HttpError(
          409,
          'Rotation overlaps existing rotation',
          undefined,
          ErrorCode.ENTITY_ALREADY_EXISTS,
        )
      );
    const result = await prisma.caravanRotation.create({ data: entity });
    logger.info('caravan.rotation.create.success', { id: result.id, type: result.type });
    return result;
  } catch (error) {
    logger.error('caravan.rotation.create.failed', { error });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Rotation');
  }
};

/** Rotation güncelleme use-case'i. */
export const updateRotation = async (data: UpdateRotationCommand) => {
  try {
    ensurePermission('rotation/UPDATE', { allowRoles: ['ADMIN'] });

    logger.debug('caravan.rotation.update.start', { id: data.id });
    const parsed = validate(updateRotationCommandSchema, data);
    const existing = await prisma.caravanRotation.findUnique({ where: { id: data.id } });
    if (!existing)
      throw new HttpError(
        404,
        `Rotation with id: ${data.id} is not found`,
        undefined,
        ErrorCode.ENTITY_NOT_FOUND,
      );
    const entity = toUpdate(parsed, existing);
    const [ok, err] = await rulesService.runRules<RotationEntity>(
      'caravan.rotation.update',
      entity,
    );
    if (!ok)
      throw (
        err ??
        new HttpError(
          409,
          'Rotation overlaps another rotation',
          undefined,
          ErrorCode.ENTITY_ALREADY_EXISTS,
        )
      );

    const result = await prisma.caravanRotation.update({
      where: { id: data.id },
      data: parsed,
    });
    logger.info('caravan.rotation.update.success', { id: result.id });
    return result;
  } catch (error) {
    logger.error('caravan.rotation.update.failed', { error, id: data.id });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Rotation');
  }
};

/** Rotation silme use-case'i. */
export const deleteRotation = async (id: string) => {
  try {
    ensurePermission('rotation/DELETE', { allowRoles: ['ADMIN'] });

    logger.debug('caravan.rotation.delete.start', { id });
    const result = await prisma.caravanRotation.delete({
      where: { id },
    });
    logger.info('caravan.rotation.delete.success', { id: result.id });
  } catch (error) {
    logger.error('caravan.rotation.delete.failed', { error, id });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Rotation');
  }
};

/** Tekil rotation sorgusu. */
export const getRotation = async (id: string) => {
  try {
    ensurePermission('rotation/READ', { allowRoles: ['ADMIN'] });

    logger.debug('caravan.rotation.get.start', { id });
    const result = await prisma.caravanRotation.findUnique({
      where: { id },
    });
    if (!result)
      throw new HttpError(
        404,
        `Rotation with id: ${id} is not found`,
        undefined,
        ErrorCode.ENTITY_NOT_FOUND,
      );
    return result;
  } catch (error) {
    logger.error('caravan.rotation.get.failed', { error, id });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Rotation');
  }
};

/** Rotation listeleme. */
export const listRotation = async (req: ListItemRequest) => {
  const { search, query, page, size, sort } = req.query;
  try {
    ensurePermission('rotation/QUERY', { allowRoles: ['ADMIN'] });

    logger.debug('caravan.rotation.list.start', { search, query, page, size, sort });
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
    logger.info('caravan.rotation.list.success', { count: items.length, totalItems });
    return listResult;
  } catch (error) {
    logger.error('caravan.rotation.list.failed', { error });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Rotation');
  }
};

/** Rotation'a item ekleme. */
export const addRotationItems = async (data: AddRotationItemsCommand) => {
  try {
    ensurePermission('rotation/CREATE', { allowRoles: ['ADMIN'] });

    logger.debug('caravan.rotation.items.add.start', {
      rotationId: data.rotationId,
      count: data.items?.length,
    });
    const parsed = validate(addRotationItemsCommandSchema, data);
    const { rotationId, items } = parsed;
    const result = await prisma.caravanRotationItem.createMany({
      data: items.map(item => ({
        rotationId,
        ...item,
      })),
    });
    logger.info('caravan.rotation.items.add.success', { rotationId, inserted: result.count });
    return result;
  } catch (error) {
    logger.error('caravan.rotation.items.add.failed', {
      error,
      rotationId: data.rotationId,
    });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'caravanRotationItem');
  }
};

/** Rotation'dan item silme. */
export const deleteRotationItems = async (data: DeleteRotationItemsCommand) => {
  try {
    ensurePermission('rotation/DELETE', { allowRoles: ['ADMIN'] });

    logger.debug('caravan.rotation.items.delete.start', {
      rotationId: data.rotationId,
      all: data.all,
      count: data.itemIds?.length,
    });
    const parsed = validate(deleteRotationItemsCommandSchema, data);
    const { rotationId, itemIds, all } = parsed;

    if (all) {
      await prisma.caravanRotationItem.deleteMany({
        where: { rotationId },
      });
      logger.info('caravan.rotation.items.delete.all.success', { rotationId });
      return;
    }
    if (itemIds && itemIds.length > 0) {
      const result = await prisma.caravanRotationItem.deleteMany({
        where: {
          rotationId,
          itemId: { in: itemIds },
        },
      });
      logger.info('caravan.rotation.items.delete.batch.success', {
        rotationId,
        deleted: result.count,
      });
      return result;
    }
    throw new HttpError(400, 'You must provide itemIds or set all: true');
  } catch (error) {
    logger.error('caravan.rotation.items.delete.failed', {
      error,
      rotationId: data.rotationId,
    });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Rotation');
  }
};

/** Aktif rotation'ı getirir ve item'larını modeller. */
export const getCurrentRotation = async (req: ListItemRequest) => {
  const now = new Date();
  try {
    ensurePermission('rotation/CURRENT', { allowRoles: ['ADMIN', 'USER'] });
    logger.debug('caravan.rotation.current.start');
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
      throw new HttpError(404, 'No active rotation found', undefined, ErrorCode.ENTITY_NOT_FOUND);
    }
    logger.info('caravan.rotation.current.success', { id: result.id, type: result.type });
    return await getRotationItems(req, result.id);
  } catch (error) {
    logger.error('caravan.rotation.current.failed', { error });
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
    logger.debug('caravan.rotation.items.list.start', { rotationId, page, size, sort });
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
    logger.info('caravan.rotation.items.list.success', {
      rotationId,
      count: items.length,
      totalItems,
    });
    return listResult;
  } catch (error) {
    logger.error('caravan.rotation.items.list.failed', { error, rotationId });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'caravanRotationItem');
  }
};
