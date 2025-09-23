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
import { ListItemRequest } from '../../../core/types/schema';
import logger from '../../../core/config/logger';
import { rulesService } from '../../../core/services/rules.service';
import { toEntity, toUpdate } from './caravan.rotation.mapper';
import { ListResult, PageResult } from '../../../core/rest/result';
import { CaravanRotation, Prisma } from '@prisma/client';
import { toCaravanRotationItemModelList } from './caravan.rotation.mapper';
import { ensurePermission } from '../../../core/services/permission.service';
import { buildOrderBy, dotOrder, toCursorOrderSpec } from '../../../utils/order-by';
import {
  CARAVAN_ROTATION_CURRENT_CURSOR_DEFAULTS,
  CARAVAN_ROTATION_CURRENT_SORT_CFG,
} from './caravan.rotation.config';
import { decodeCursor, encodeCursor } from '../../../utils/keyset-helpers';
import {
  buildKeysetWhereGeneric,
  normalizeCursorPayload,
  pickCursorFromRow,
} from '../../../utils/keyset-where';
import { buildWhere } from '../../../utils/filter-parser';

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
    const isPaged = page !== undefined && size !== undefined;

    const [items, totalItems] = await Promise.all([
      prisma.caravanRotation.findMany({
        ...(isPaged ? { skip: (page! - 1) * size!, take: size! } : {}),
      }),
      prisma.caravanRotation.count(),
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

/** Rotation için item listeleme (paged/list) ve modele dönüştürme. */
export const getRotationItems = async (
  req: ListItemRequest,
  rotationId: string,
): Promise<PageResult<CaravanRotationItemModel> | ListResult<CaravanRotationItemModel>> => {
  const { page, size, sort } = req.query;
  try {
    logger.debug('caravan.rotation.items.list.start', { rotationId, page, size, sort });
    const isPaged = page !== undefined && size !== undefined;

    const [rows, totalItems] = await Promise.all([
      prisma.caravanRotationItem.findMany({
        where: { rotationId },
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

/** Aktif rotation'ı getirir ve item'larını modeller. */
export const getCurrentRotation = async (req: ListItemRequest) => {
  try {
    const { cursor, limit } = req.query;
    ensurePermission('rotation/CURRENT', { allowRoles: ['ADMIN', 'USER'] });
    logger.debug('caravan.rotation.current.start', { cursor, limit });
    const baseWhere = buildWhere({
      searchFields: [],
    });
    const orderByRaw = buildOrderBy(
      undefined,
      CARAVAN_ROTATION_CURRENT_SORT_CFG,
      CARAVAN_ROTATION_CURRENT_CURSOR_DEFAULTS,
    );
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset({
      where: baseWhere,
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
    });
    logger.info('caravan.rotation.current.success', {
      count: result.data.length,
      nextCursor: result.cursor,
    });
    return result;
  } catch (error) {
    logger.error('caravan.rotation.current.failed', { error });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Rotation');
  }
};

async function listWithCursorKeyset(args: {
  where: Prisma.CaravanRotationItemWhereInput;
  orderByRaw: { [key: string]: 'asc' | 'desc' }[];
  cursor?: string;
  limit: number;
}) {
  const now = new Date();
  // 1) Page-based sort → cursor-friendly spec
  const orderSpec = toCursorOrderSpec(
    args.orderByRaw,
    CARAVAN_ROTATION_CURRENT_SORT_CFG,
    CARAVAN_ROTATION_CURRENT_CURSOR_DEFAULTS,
  );

  // 2) Cursor’ı decode et ve tiplerine çevir
  const rawPayload = decodeCursor<Record<string, unknown>>(args.cursor);
  const after = normalizeCursorPayload(rawPayload, CARAVAN_ROTATION_CURRENT_SORT_CFG);

  // 3) Keyset WHERE (N alanlı lexicographic)
  const keysetWhere = buildKeysetWhereGeneric(after, orderSpec);

  // 4) Prisma orderBy (dot-path)
  const orderBy = orderSpec.map(o => dotOrder(o.key, o.dir)) as any;

  const rows = await prisma.caravanRotationItem.findMany({
    where: {
      AND: [args.where, keysetWhere],
      Rotation: { startsAt: { lte: now }, endsAt: { gte: now } },
    },
    orderBy, // ← artık dotOrder ile nested
    take: args.limit,
    include: {
      Item: { include: { category: true } },
      StoreProduct: true,
    },
  });

  // 5) Next cursor (satırdan alanları topla → encode)
  const last = rows[rows.length - 1];
  const nextCursor = last ? encodeCursor(pickCursorFromRow(last, orderSpec)) : undefined;
  const items = toCaravanRotationItemModelList(rows);
  return {
    data: items,
    cursor: nextCursor,
    limit: args.limit,
  };
}
