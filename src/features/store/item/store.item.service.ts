import { Prisma, StoreItem, StoreItemBidStatus, StoreItemStatus } from '@prisma/client';
import prisma from '../../../core/config/db';
import logger from '../../../core/config/logger';
import { ensurePermission, runAs } from '../../../core/services/permission.service';
import { rulesService } from '../../../core/services/rules.service';
import { HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import {
  changeUserItemOwner,
  changeUserItemStatus,
  getUserItemById,
} from '../../item/item.service';
import { StoreItemBidCtx, StoreItemCancelCtx, StoreItemCreateCtx } from './store.item.rule';
import { bidStoreItemCommandSchema, createStoreItemCommandSchema } from './store.item.schema';
import { CreateStoreItemCommand } from './store.item.types';
import { ListResult } from '../../../core/rest/result';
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
import { reserveFunds, transferOneToOneFunds } from '../../wallet/wallet.service';
import { emitPurchaseCompleted } from './store.item.event';
import { StoreIncomingBidView } from '../../user/store/user.store.types';

export const createStoreItem = async (command: unknown) => {
  try {
    const data = createStoreItemCommandSchema.parse(command);
    ensurePermission('storeItem/OWN_CREATE', { allowRoles: ['USER'], ownerId: data.sellerId });
    logger.debug('storeItem.create.start', data);
    const result = await prisma.$transaction(async tx => {
      const userItem = await getUserItemById(tx, data.userItemId);
      const [ok, ruleErr] = await rulesService.runRules<StoreItemCreateCtx>('storeItem.create', {
        sellerId: data.sellerId,
        userItemId: data.userItemId,
        userItem,
      });
      if (!ok) throw ruleErr;
      await changeUserItemStatus(tx, {
        userItemId: data.userItemId,
        status: 'ON_SALE',
      });
      const created = await tx.storeItem.create({
        data: {
          userItemId: data.userItemId,
          sellerId: data.sellerId,
          currency: data.currency,
          price: new Prisma.Decimal(data.price),
          quantity: data.quantity,
          note: data.note,
          itemId: userItem.itemId,
          name: userItem.name,
          description: userItem.description,
          imageUrl: userItem.imageUrl,
        },
      });
      return created;
    });

    logger.info('storeItem.create.success', {
      storeItemId: result.id,
      userItemId: result.userItemId,
      sellerId: result.sellerId,
    });

    return { data: result };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreItem');
  }
};

export const getStoreItem = async (id: string) => {
  try {
    // temel okuma izni (auth zorunlu)
    ensurePermission('storeItem/READ', { allowRoles: ['USER', 'ADMIN', 'SUPER_ADMIN'] });

    const si = await prisma.storeItem.findUnique({ where: { id } });
    if (!si) throw new HttpError(404, 'StoreItem not found');

    // ACTIVE DEĞİLSE: yalnızca owner veya SUPER_ADMIN görebilsin, aksi halde 404 ile gizle
    if (si.status !== StoreItemStatus.ACTIVE) {
      let permitted = false;
      try {
        // owner (sellerId eşleşirse) **veya** SUPER_ADMIN ise geçsin
        ensurePermission('storeItem/OWN_READ_NON_ACTIVE', {
          ownerId: si.sellerId,
          allowRoles: ['USER'],
        });
        permitted = true;
      } catch {
        // ignore: yetkin yoksa permitted=false kalır
      }
      if (!permitted) {
        // 403 yerine 404: varlığın sızmasını engelle
        throw new HttpError(404, 'StoreItem not found');
      }
    }

    return si;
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
      allowRoles: ['USER', 'ADMIN', 'SUPER_ADMIN'],
      ownerId: existing.sellerId,
    });

    const [ok, err] = await rulesService.runRules<StoreItemCancelCtx>('storeItem.cancel', {
      storeItem: { id: existing.id, status: existing.status },
    });
    if (!ok) throw err;

    await prisma.$transaction(async tx => {
      // 1) UserItem geri OWNED
      await changeUserItemStatus(tx, {
        userItemId: existing.userItemId,
        status: 'OWNED',
      });

      // 2) Hard delete yerine soft delete
      const { count } = await tx.storeItem.updateMany({
        where: { id, status: StoreItemStatus.ACTIVE },
        data: { status: StoreItemStatus.CANCELLED },
      });
      if (count !== 1) throw new HttpError(409, 'StoreItem is no longer ACTIVE');
    });

    logger.info('storeItem.delete.success', {
      storeItemId: id,
      userItemId: existing.userItemId,
      sellerId: existing.sellerId,
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreItem');
  }
};

export const purchaseStoreItem = async (storeItemId: string, buyerId: string) => {
  try {
    logger.debug('storeItem.purchase.start', { storeItemId, buyerId });

    const existing = await prisma.storeItem.findUnique({ where: { id: storeItemId } });
    if (!existing) throw new HttpError(404, 'StoreItem not found');

    ensurePermission('storeItem/PURCHASE', { allowRoles: ['USER', 'ADMIN', 'SUPER_ADMIN'] });
    if (existing.sellerId === buyerId) {
      throw new HttpError(409, 'Seller cannot purchase own item');
    }

    const result = await prisma.$transaction(async tx => {
      // 1) Optimistic lock: sadece ACTIVE ise SOLD’a çek
      const { count } = await tx.storeItem.updateMany({
        where: { id: storeItemId, status: StoreItemStatus.ACTIVE },
        data: { status: StoreItemStatus.SOLD, soldAt: new Date() },
      });
      if (count !== 1) throw new HttpError(409, 'Item is no longer available');

      // 2) Fon transferi + status/owner değişimi — permission için SUPER_ADMIN olarak çalıştır
      await runAs(async () => {
        // Para transferi (Decimal: existing.price)
        await transferOneToOneFunds(tx, {
          fromUserId: buyerId,
          toUserId: existing.sellerId,
          currency: existing.currency,
          amount: existing.price,
        });

        // UserItem: ON_SALE → OWNED
        await changeUserItemStatus(tx, {
          userItemId: existing.userItemId,
          status: 'OWNED',
        });

        // Sahipliği buyer’a geçir
        await changeUserItemOwner(tx, existing.userItemId, buyerId);
      }, 'SUPER_ADMIN');

      // 3) Güncel kaydı dön
      return tx.storeItem.findUnique({ where: { id: storeItemId } });
    });

    logger.info('storeItem.purchase.success', { storeItemId, buyerId });
    emitPurchaseCompleted({ storeItemId, buyerId, sellerId: existing.sellerId });
    return;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreItem');
  }
};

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
  });

  // 5) Next cursor (satırdan alanları topla → encode)
  const last = rows[rows.length - 1];
  const nextCursor = last ? encodeCursor(pickCursorFromRow(last, orderSpec)) : undefined;

  return {
    data: rows,
    cursor: nextCursor,
    limit: args.limit,
  };
}

export const listStoreItem = async (req: ListItemRequest) => {
  const { search, query, sort, cursor, limit } = req.query;

  try {
    // temel izin: herkes listeleyebilir (kendi auth sistemine göre)
    ensurePermission('storeItem/QUERY', { allowRoles: ['USER', 'ADMIN', 'SUPER_ADMIN'] });

    // kullanıcı SUPER_ADMIN mi?
    let isSuperAdmin = false;
    try {
      ensurePermission('storeItem/QUERY_STATUS', { allowRoles: ['SUPER_ADMIN'] });
      isSuperAdmin = true;
    } catch {
      isSuperAdmin = false;
    }

    // Kullanıcı SUPER_ADMIN değilse status filtrelerini tamamen YOK SAY
    const rawQuery = Array.isArray(query) ? query : query ? [query] : [];
    const STATUS_RE = /^(status)(==|=cont=|>=|<=|>|<)/i;
    const sanitizedQuery = isSuperAdmin ? rawQuery : rawQuery.filter(q => !STATUS_RE.test(q));
    const hasStatusFilter = rawQuery.some(q => STATUS_RE.test(q));

    // where’i kur
    const baseWhere = buildWhere({
      search,
      query: sanitizedQuery,
      searchFields: ['name', 'description'],
    });

    // Default kural: herkes için ACTIVE.
    // SUPER_ADMIN olsa bile, özel status filtresi göndermediği sürece ACTIVE veririz.
    const enforcedStatus =
      !isSuperAdmin || !hasStatusFilter ? { status: StoreItemStatus.ACTIVE } : {};

    const where: Prisma.StoreItemWhereInput = {
      AND: [baseWhere, enforcedStatus],
    };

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
      prisma.storeItem.findMany({ where, orderBy: orderByRaw }),
      prisma.storeItem.count({ where }),
    ]);

    const listResult: ListResult<StoreItem> = { data: rows, totalItems };
    logger.info('storeItem.list.success.flat', { count: rows.length, totalItems, sort });
    return listResult;
  } catch (error) {
    logger.error('storeItem.list.failed', { error });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreItem');
  }
};

export const bidStoreItem = async (command: unknown) => {
  try {
    const data = bidStoreItemCommandSchema.parse(command);
    logger.debug('storeItem.bid.start', { ...data });
    ensurePermission('storeItem/BID', { allowRoles: ['USER'] });
    const existing = await getStoreItem(data.storeItemId);
    const [ok, err] = await rulesService.runRules<StoreItemBidCtx>('storeItem.bid', {
      storeItem: {
        id: existing.id,
        status: existing.status,
        price: existing.price,
        sellerId: existing.sellerId,
      },
      bidderId: data.bidderId,
      bid: data.bid,
    });
    if (!ok) throw err;
    const result = await prisma.$transaction(async tx => {
      const created = await tx.storeItemBid.create({
        data: {
          storeItemId: data.storeItemId,
          bidderId: data.bidderId,
          bid: data.bid,
          currency: existing.currency,
          status: StoreItemBidStatus.PLACED,
        },
        include: {
          storeItem: true,
          bidder: true,
        },
      });
      await reserveFunds(tx, {
        userId: data.bidderId,
        currency: existing.currency,
        amount: data.bid,
      });
      const bidView: StoreIncomingBidView = {
        id: created.id,
        storeItemId: created.storeItem.id,
        bidderId: created.bidderId,
        bidderUsername: created.bidder.username,
        bidderAvatarUrl: created.bidder.avatarUrl ?? '',
        storeItemName: created.storeItem.name,
        storeItemDescription: created.storeItem.description,
        storeItemImageUrl: created.storeItem.imageUrl,
        storeItemPrice: created.storeItem.price.toString(),
        storeItemCurrency: created.storeItem.currency,
        bid: created.bid.toString(),
        currency: created.currency,
        createdAt: created.createdAt,
        status: created.status,
      };
      return bidView;
    });
    logger.info('storeItem.bid.success', {
      storeItemId: data.storeItemId,
      bidderId: data.bidderId,
      bid: data.bid,
    });
    return { data: result };
  } catch (error) {
    logger.error('storeItem.bid.failed', { error });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreItemBid');
  }
};
