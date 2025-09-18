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
import { buildOrderBy, buildWhere } from '../../../utils/filterParser';
import { CursorResult, ListResult, PageResult } from '../../../core/rest/result';
import { ListItemRequest } from '../../../core/types/schema';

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
        name: userItem.name,
        description: userItem.description,
        imageUrl: userItem.imageUrl,
        game: userItem.game,
        category: userItem.category,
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
      name: userItem.name,
      description: userItem.description,
      imageUrl: userItem.imageUrl,
      game: userItem.game,
      category: userItem.category,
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
  name: si.Item.name,
  description: si.Item.description,
  imageUrl: si.Item.imageUrl,
  game: si.Item.game?.name ?? null,
  category: si.Item.category?.name ?? null,
});

const ensureStableOrderBy = (ob: ReturnType<typeof buildOrderBy>) =>
  ob.some(o => Object.prototype.hasOwnProperty.call(o, 'id'))
    ? ob
    : [...ob, { id: 'desc' as const }];

const baseInclude = {
  Item: {
    include: {
      game: { select: { name: true } },
      category: { select: { name: true } },
    },
  },
} as const;

async function listWithCursor(args: {
  where: any;
  orderBy: ReturnType<typeof buildOrderBy>;
  cursor?: string;
  limit: number;
}): Promise<CursorResult<StoreItemView, string | undefined>> {
  const rows = await prisma.storeItem.findMany({
    where: args.where,
    orderBy: args.orderBy,
    take: args.limit,
    ...(args.cursor ? { cursor: { id: String(args.cursor) }, skip: 1 } : {}),
    include: baseInclude,
  });

  const views = rows.map(mapToView);
  const nextCursor = rows.length === args.limit ? rows[rows.length - 1].id : undefined;

  return { data: views, cursor: nextCursor, limit: args.limit };
}

async function listWithPaging(args: {
  where: any;
  orderBy: ReturnType<typeof buildOrderBy>;
  page: number;
  size: number;
}): Promise<PageResult<StoreItemView>> {
  const [rows, totalItems] = await Promise.all([
    prisma.storeItem.findMany({
      where: args.where,
      orderBy: args.orderBy,
      skip: (args.page - 1) * args.size,
      take: args.size,
      include: baseInclude,
    }),
    prisma.storeItem.count({ where: args.where }),
  ]);

  const views = rows.map(mapToView);
  const totalPages = Math.max(1, Math.ceil(totalItems / args.size));

  return {
    data: views,
    page: args.page,
    size: args.size,
    totalItems,
    totalPages,
    hasNextPage: args.page < totalPages,
    hasPrevPage: args.page > 1,
  };
}

export const listStoreItem = async (req: ListItemRequest) => {
  const { search, query, page, size, sort, cursor, limit } = req.query as any;

  try {
    ensurePermission('storeItem/QUERY', { allowRoles: ['ADMIN', 'USER'] });

    // dot-notation destekli: Item.name / Item.description araması
    const where = buildWhere({
      search,
      query,
      searchFields: ['Item.name', 'Item.description'],
    });

    let orderBy = ensureStableOrderBy(buildOrderBy(sort));
    const isCursor = cursor !== undefined && limit !== undefined;
    const isPaged = page !== undefined && size !== undefined;

    if (isCursor) {
      const take = Math.max(1, Math.min(Number(limit), 100));
      const result = await listWithCursor({ where, orderBy, cursor: String(cursor), limit: take });
      logger.info('storeItem.list.success.cursor', {
        count: result.data.length,
        nextCursor: result.cursor,
      });
      return result;
    }

    if (isPaged) {
      const safeSize = Math.max(Number(size), 1);
      const currentPage = Math.max(Number(page), 1);
      const result = await listWithPaging({ where, orderBy, page: currentPage, size: safeSize });
      logger.info('storeItem.list.success.page', {
        count: result.data.length,
        totalItems: result.totalItems,
      });
      return result;
    }

    // default: FLAT LIST (bu fonksiyonda kalsın)
    const [rows, totalItems] = await Promise.all([
      prisma.storeItem.findMany({ where, orderBy, include: baseInclude }),
      prisma.storeItem.count({ where }),
    ]);

    const views = rows.map(mapToView);
    const listResult: ListResult<StoreItemView> = { data: views, totalItems };
    logger.info('storeItem.list.success.flat', { count: views.length, totalItems });
    return listResult;
  } catch (error) {
    logger.error('storeItem.list.failed', { error });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreItem');
  }
};
