import { Prisma } from '@prisma/client';
import prisma from '../../../core/config/db';
import logger from '../../../core/config/logger';
import { ensurePermission } from '../../../core/services/permission.service';
import { rulesService } from '../../../core/services/rules.service';
import { HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import { changeUserItemStatus, getUserItemById } from '../../item/item.service';
import { StoreItemCreateCtx } from './store.item.rule';
import { createStoreItemCommandSchema } from './store.item.schema';
import { CreateStoreItemCommand, StoreItemView } from './store.item.types';
import { ListResult, PageResult } from '../../../core/rest/result';
import { ListItemRequest } from '../../../core/types/schema';
import {
  buildKeysetWhereGeneric,
  normalizeCursorPayload,
  pickCursorFromRow,
} from '../../../utils/keyset-where';
import { STORE_ITEM_CURSOR_DEFAULTS, STORE_ITEM_SORT_CFG } from './store.item.config';
import { buildOrderBy, toCursorOrderSpec } from '../../../utils/order-by';
import { decodeCursor, encodeCursor } from '../../../utils/keyset-helpers';
import { buildWhere } from '../../../utils/filter-parser';

export const createStoreItem = async (command: CreateStoreItemCommand): Promise<StoreItemView> => {
  try {
    ensurePermission('storeItem/OWN_CREATE', { allowRoles: ['USER'], ownerId: command.sellerId });
    const data = createStoreItemCommandSchema.parse(command);
    logger.debug('storeItem.create.start', data);
    const result = await prisma.$transaction(async tx => {
      const userItem = await getUserItemById(tx, data.sellerId, data.itemId);
      const [ok, ruleErr] = await rulesService.runRules<StoreItemCreateCtx>('storeItem.create', {
        sellerId: data.sellerId,
        itemId: data.itemId,
        userItem,
      });
      if (!ok) throw ruleErr;
      await changeUserItemStatus(tx, {
        userId: data.sellerId,
        itemId: data.itemId,
        status: 'ON_SALE',
      });

      // 2.b) StoreItem kaydını ekle
      const created = await tx.storeItem.create({
        data: {
          itemId: data.itemId,
          sellerId: data.sellerId,
          currency: data.currency,
          price: new Prisma.Decimal(data.price),
        },
      });

      const result: StoreItemView = {
        id: created.id,
        itemId: created.itemId,
        sellerId: created.sellerId,
        price: created.price,
        currency: created.currency,
        name: userItem.name,
        description: userItem.description,
        imageUrl: userItem.imageUrl,
        game: userItem.game,
        category: userItem.category,
        createdAt: created.createdAt,
      };

      return result;
    });

    logger.info('storeItem.create.success', {
      storeItemId: result.id,
      itemId: result.itemId,
      sellerId: result.sellerId,
    });

    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreItem');
  }
};

export const getStoreItem = async (id: string): Promise<StoreItemView> => {
  try {
    ensurePermission('storeItem/READ', { allowRoles: ['USER'] });
    const si = await prisma.storeItem.findUnique({ where: { id } });
    if (!si) throw new HttpError(404, 'StoreItem not found');
    const userItem = await getUserItemById(prisma, si.sellerId, si.itemId);
    const view: StoreItemView = {
      id: si.id,
      itemId: si.itemId,
      sellerId: si.sellerId,
      price: si.price,
      currency: si.currency,
      name: userItem.name,
      description: userItem.description,
      imageUrl: userItem.imageUrl,
      game: userItem.game,
      category: userItem.category,
      createdAt: si.createdAt,
    };
    return view;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreItem');
  }
};

export const deleteStoreItem = async (id: string): Promise<void> => {
  try {
    const existing = await prisma.storeItem.findUnique({ where: { id } });
    if (!existing) throw new HttpError(404, 'StoreItem not found');

    ensurePermission('storeItem/OWN_DELETE', {
      allowRoles: ['USER'],
      ownerId: existing.sellerId,
    });

    await prisma.$transaction(async tx => {
      await changeUserItemStatus(tx, {
        userId: existing.sellerId,
        itemId: existing.itemId,
        status: 'OWNED',
      });

      await tx.storeItem.delete({ where: { id } });
    });

    logger.info('storeItem.delete.success', {
      storeItemId: id,
      itemId: existing.itemId,
      sellerId: existing.sellerId,
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreItem');
  }
};

export const purchaseStoreItem = async (storeItemId: string, buyerId: string) => {
  try {
  } catch (error) {}
};

type JoinedRow = Prisma.StoreItemGetPayload<{
  include: {
    Item: {
      include: {
        game: { select: { name: true } };
        category: { select: { name: true } };
      };
    };
  };
}>;

const mapToView = (si: JoinedRow): StoreItemView => ({
  id: si.id,
  itemId: si.itemId,
  sellerId: si.sellerId,
  price: si.price,
  currency: si.currency,
  name: si.Item.name,
  description: si.Item.description,
  imageUrl: si.Item.imageUrl,
  game: si.Item.game?.name ?? null,
  category: si.Item.category?.name ?? null,
  createdAt: si.createdAt,
});

const baseInclude = {
  Item: {
    include: {
      game: { select: { name: true } },
      category: { select: { name: true } },
    },
  },
} as const;

async function listWithCursorKeyset(args: {
  where: Prisma.StoreItemWhereInput;
  orderByRaw: { [key: string]: 'asc' | 'desc' }[];
  cursor?: string;
  limit: number;
}) {
  // 1) Page-based sort → cursor-friendly spec
  const orderSpec = toCursorOrderSpec(
    args.orderByRaw,
    STORE_ITEM_SORT_CFG,
    STORE_ITEM_CURSOR_DEFAULTS,
  );

  // 2) Cursor’ı decode et ve tiplerine çevir
  const rawPayload = decodeCursor<Record<string, unknown>>(args.cursor);
  const after = normalizeCursorPayload(rawPayload, STORE_ITEM_SORT_CFG);

  // 3) Keyset WHERE (N alanlı lexicographic)
  const keysetWhere = buildKeysetWhereGeneric(after, orderSpec);

  // 4) Prisma orderBy (dot-path)
  const orderBy = orderSpec.map(o => ({ [o.key]: o.dir })) as any;

  const rows = await prisma.storeItem.findMany({
    where: { AND: [args.where, keysetWhere] },
    orderBy,
    take: args.limit,
    include: baseInclude,
  });

  // 5) Next cursor (satırdan alanları topla → encode)
  const last = rows[rows.length - 1];
  const nextCursor = last ? encodeCursor(pickCursorFromRow(last, orderSpec)) : undefined;

  return {
    data: rows.map(mapToView),
    cursor: nextCursor,
    limit: args.limit,
  };
}

export const listStoreItem = async (req: ListItemRequest) => {
  const { search, query, sort, cursor, limit } = req.query;

  try {
    ensurePermission('storeItem/QUERY', { allowRoles: ['ADMIN', 'USER'] });

    const where = buildWhere({
      search,
      query,
      searchFields: ['Item.name', 'Item.description'],
    });

    const orderByRaw = buildOrderBy(sort, STORE_ITEM_SORT_CFG, STORE_ITEM_CURSOR_DEFAULTS);

    const isCursor = typeof limit !== 'undefined';

    if (isCursor) {
      const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
      const result = await listWithCursorKeyset({
        where,
        orderByRaw,
        cursor: cursor ? String(cursor) : undefined,
        limit: take,
      });
      logger.info('storeItem.list.success.cursor', {
        count: result.data.length,
        nextCursor: result.cursor,
        sort,
      });
      return result;
    }
    const [rows, totalItems] = await Promise.all([
      prisma.storeItem.findMany({ where, orderBy: orderByRaw, include: baseInclude }),
      prisma.storeItem.count({ where }),
    ]);
    const views = rows.map(mapToView);
    const listResult: ListResult<StoreItemView> = { data: views, totalItems };
    logger.info('storeItem.list.success.flat', { count: views.length, totalItems, sort });
    return listResult;
  } catch (error) {
    logger.error('storeItem.list.failed', { error });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreItem');
  }
};
