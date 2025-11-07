import prisma from '../../../core/config/db';
import { validate } from '../../../utils/validate';
import {
  createCaravanItemCommandSchema,
  updateCaravanItemCommandSchema,
} from './caravan.item.schema';
import { ErrorCode, HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import logger from '../../../core/config/logger';
import { rulesService } from '../../../core/services/rules.service';
import { CaravanItem, CaravanItemStatus } from '@prisma/client';
import { ensurePermission, hasRole } from '../../../core/services/permission.service';
import { ListItemRequest } from '../../../core/types/schema';
import { CARAVAN_ITEM_CURSOR_DEFAULTS, CARAVAN_ITEM_SORT_CFG } from './caravan.item.config';
import { buildOrderBy } from '../../../utils/order-by';
import { listWithCursorKeyset } from '../../../utils/cursor-helper';
import { Prisma } from '@prisma/client';
import { CaravanItemModel } from './caravan.item.types';
import { buildWhere } from '../../../utils/filter-parser';

export const createCaravanItem = async (data: unknown) => {
  try {
    ensurePermission('caravanItem/CREATE', { allowRoles: ['ADMIN'] });
    const parsed = validate(createCaravanItemCommandSchema, data);
    const { storeProductId, itemId, status, startsAt, endsAt } = parsed;
    logger.debug('caravan.item.create.start', { storeProductId, itemId, status, startsAt, endsAt });

    const [ok, err] = await rulesService.runRules<
      Omit<CaravanItem, 'id' | 'createdAt' | 'updatedAt'>
    >('caravan.item.create', { storeProductId, itemId, status, startsAt, endsAt });
    if (!ok) throw err;

    const result = await prisma.caravanItem.create({ data: parsed });

    logger.info('caravan.item.create.success', {
      id: result.id,
      storeProductId,
      itemId,
      status,
      startsAt,
      endsAt,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'CaravanItem');
  }
};

export const updateCaravanItem = async (data: unknown) => {
  try {
    ensurePermission('caravanItem/UPDATE', { allowRoles: ['ADMIN'] });

    const parsed = validate(updateCaravanItemCommandSchema, data);
    const { id, status, startsAt, endsAt } = parsed;

    const existingItem = await prisma.caravanItem.findUnique({
      where: { id },
    });

    if (!existingItem) {
      throw new HttpError(404, 'This item does not exist', undefined, ErrorCode.ENTITY_NOT_FOUND);
    }

    const finalData = {
      id: id as string,
      status: status ?? existingItem.status,
      startsAt: startsAt ?? existingItem.startsAt,
      endsAt: endsAt ?? existingItem.endsAt,
      storeProductId: existingItem.storeProductId,
    };

    logger.debug('caravan.item.update.start', finalData);
    const [ok, err] = await rulesService.runRules('caravan.item.update', finalData);
    if (!ok) throw err;
    const result = await prisma.caravanItem.update({
      where: { id: finalData.id },
      data: {
        status: finalData.status,
        startsAt: finalData.startsAt,
        endsAt: finalData.endsAt,
      },
    });
    logger.info('caravan.item.update.success', {
      id: result.id,
      storeProductId: finalData.storeProductId,
      status: finalData.status,
      startsAt: finalData.startsAt,
      endsAt: finalData.endsAt,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'CaravanItem');
  }
};

export const deleteCaravanItem = async (id: string) => {
  try {
    ensurePermission('caravanItem/DELETE', { allowRoles: ['ADMIN'] });
    logger.debug('caravan.item.delete.start', { id });
    await prisma.caravanItem.delete({ where: { id } });
    logger.info('caravan.item.delete.success', { id });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'CaravanItem');
  }
};

export const getCaravanItem = async (id: string) => {
  try {
    ensurePermission('caravanItem/GET', { allowRoles: ['ADMIN', 'USER'] });
    const isAdmin = hasRole('ADMIN');
    const where = {
      id,
      ...(isAdmin ? {} : { status: CaravanItemStatus.ACTIVE }),
    };
    logger.debug('caravan.item.get.start', { id });
    const result = await prisma.caravanItem.findUnique({
      where,
      select: {
        id: true,
        startsAt: true,
        endsAt: true,
        item: {
          select: {
            id: true,
            name: true,
            imageUrl: true,
          },
        },
        storeProduct: {
          select: {
            defaultPrice: true,
            defaultPriceCurrency: true,
            googleProductId: true,
            appleProductId: true,
          },
        },
      },
    });
    if (!result) {
      throw new HttpError(404, 'This item does not exist', undefined, ErrorCode.ENTITY_NOT_FOUND);
    }
    logger.info('caravan.item.get.success', { id: result.id });
    return {
      id: result.id,
      itemId: result.item.id,
      name: result.item.name,
      imageUrl: result.item.imageUrl,
      startsAt: result.startsAt,
      endsAt: result.endsAt,
      defaultPrice: result.storeProduct.defaultPrice,
      defaultPriceCurrency: result.storeProduct.defaultPriceCurrency,
      googleProductId: result.storeProduct.googleProductId,
      appleProductId: result.storeProduct.appleProductId,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'CaravanItem');
  }
};

export const getActiveCaravanItems = async (req: ListItemRequest) => {
  try {
    ensurePermission('caravanItem/GET', { allowRoles: ['ADMIN', 'USER'] });
    const { cursor, limit, sort } = req.query;
    logger.debug('caravan.item.getActive.start');
    const orderByRaw = buildOrderBy(sort, CARAVAN_ITEM_SORT_CFG, CARAVAN_ITEM_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset<
      Prisma.CaravanItemWhereInput,
      Prisma.CaravanItemGetPayload<{ include: { item: true; storeProduct: true } }>,
      CaravanItemModel
    >({
      prismaFindMany: args =>
        prisma.caravanItem.findMany({
          ...(args as Prisma.CaravanItemFindManyArgs),
          include: { item: true, storeProduct: true },
        }),
      sortCfg: CARAVAN_ITEM_SORT_CFG,
      cursorDefaults: CARAVAN_ITEM_CURSOR_DEFAULTS,
      where: { status: CaravanItemStatus.ACTIVE },
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
      mapRow: row => ({
        id: row.id,
        startsAt: row.startsAt,
        endsAt: row.endsAt,
        itemId: row.itemId,
        name: row.item.name,
        imageUrl: row.item.imageUrl,
        defaultPrice: row.storeProduct.defaultPrice.toString(),
        defaultPriceCurrency: row.storeProduct.defaultPriceCurrency,
        googleProductId: row.storeProduct.googleProductId,
        appleProductId: row.storeProduct.appleProductId,
      }),
    });
    logger.info('caravan.item.getActive.success', { count: result.data.length });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'CaravanItem');
  }
};

export const getAllCaravanItems = async (req: ListItemRequest) => {
  try {
    ensurePermission('caravanItem/GET', { allowRoles: ['ADMIN', 'USER'] });
    const isAdmin = hasRole('ADMIN');
    if (!isAdmin) {
      return getActiveCaravanItems(req);
    }
    const { query, cursor, limit, sort, search } = req.query;
    logger.debug('caravan.item.getAll.start');
    const baseWhere = buildWhere({
      query,
      search,
      searchFields: ['name', 'description'],
    });
    const where: Prisma.CaravanItemWhereInput = {
      ...baseWhere,
    };
    const orderByRaw = buildOrderBy(sort, CARAVAN_ITEM_SORT_CFG, CARAVAN_ITEM_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset<
      Prisma.CaravanItemWhereInput,
      Prisma.CaravanItemGetPayload<{ include: { item: true; storeProduct: true } }>,
      CaravanItemModel
    >({
      prismaFindMany: args =>
        prisma.caravanItem.findMany({
          ...(args as Prisma.CaravanItemFindManyArgs),
          include: { item: true, storeProduct: true },
        }),
      sortCfg: CARAVAN_ITEM_SORT_CFG,
      cursorDefaults: CARAVAN_ITEM_CURSOR_DEFAULTS,
      where,
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
      mapRow: row => ({
        id: row.id,
        startsAt: row.startsAt,
        endsAt: row.endsAt,
        itemId: row.itemId,
        name: row.item.name,
        imageUrl: row.item.imageUrl,
        defaultPrice: row.storeProduct.defaultPrice.toString(),
        defaultPriceCurrency: row.storeProduct.defaultPriceCurrency,
        googleProductId: row.storeProduct.googleProductId,
        appleProductId: row.storeProduct.appleProductId,
      }),
    });
    logger.info('caravan.item.getAll.success', { count: result.data.length });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'CaravanItem');
  }
};
