import { ListItemRequest } from '../../../core/types/schema';
import { HttpError } from '../../../core/types/error';
import { ensurePermission } from '../../../core/services/permission.service';
import { prismaProblems } from '../../../utils/problems';
import { getStoreItem } from '../../store/item/store.item.service';
import prisma from '../../../core/config/db';
import { StoreIncomingBidView, StoreUserBidView, UserStoreItemView } from './user.store.types';
import { Prisma, StoreItemBidStatus, StoreItemStatus } from '@prisma/client';
import { buildOrderBy } from '../../../utils/order-by';
import { buildWhere } from '../../../utils/filter-parser';
import {
  BID_SORT_CFG,
  ITEM_SORT_CFG,
  ITEM_CURSOR_DEFAULTS,
  SALE_SORT_CFG,
  SALE_CURSOR_DEFAULTS,
} from './user.store.config';
import { BID_CURSOR_DEFAULTS } from './user.store.config';
import logger from '../../../core/config/logger';
import { listWithCursorKeyset } from '../../../utils/cursor-helper';
import { StoreSaleView } from '../../store/sale/store.sale.types';

export const listUserStoreBids = async (userId: string, req: ListItemRequest) => {
  try {
    ensurePermission('bid/OWN_READ', { allowRoles: ['USER'], ownerId: userId });
    const { query, sort, cursor, limit } = req.query;
    logger.debug('bid.list.start', {
      query,
      sort,
      cursor,
      limit,
    });
    const where: Prisma.StoreItemBidWhereInput = {
      AND: [{ bidderId: userId }, buildWhere({ query })],
    };
    const orderBy = buildOrderBy(sort, BID_SORT_CFG, BID_CURSOR_DEFAULTS);

    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    // çağrı
    const result = await listWithCursorKeyset<
      Prisma.StoreItemBidWhereInput,
      Prisma.StoreItemBidGetPayload<{ include: { storeItem: true } }>,
      StoreUserBidView
    >({
      prismaFindMany: args =>
        prisma.storeItemBid.findMany({
          ...(args as Prisma.StoreItemBidFindManyArgs),
          include: { storeItem: true },
        }),
      sortCfg: BID_SORT_CFG,
      cursorDefaults: BID_CURSOR_DEFAULTS,
      where,
      orderByRaw: orderBy,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
      // include: kaldırıldı (wrapper veriyor)
      mapRow: bid => ({
        id: bid.id,
        storeItemId: bid.storeItem.id,
        storeItemName: bid.storeItem.name,
        storeItemDescription: bid.storeItem.description,
        storeItemImageUrl: bid.storeItem.imageUrl,
        storeItemPrice: bid.storeItem.price.toString(),
        storeItemCurrency: bid.storeItem.currency,
        bid: bid.bid.toString(),
        currency: bid.currency,
        createdAt: bid.createdAt,
        status: bid.status,
      }),
    });

    logger.info('bid.list.success.cursor', {
      count: result.data.length,
      nextCursor: result.cursor,
      sort,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Bid');
  }
};

export const listUserStoreItems = async (userId: string, req: ListItemRequest) => {
  try {
    ensurePermission('storeItem/OWN_READ', { allowRoles: ['USER'], ownerId: userId });
    const { query, sort, cursor, limit } = req.query;
    logger.debug('item.list.start', {
      query,
      sort,
      cursor,
      limit,
    });
    const where: Prisma.StoreItemWhereInput = {
      AND: [{ sellerId: userId }, buildWhere({ query })],
    };
    const orderBy = buildOrderBy(sort, ITEM_SORT_CFG, ITEM_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset<
      Prisma.StoreItemWhereInput,
      Prisma.StoreItemGetPayload<{ include: { seller: true } }>,
      UserStoreItemView
    >({
      prismaFindMany: args =>
        prisma.storeItem.findMany({
          ...(args as Prisma.StoreItemFindManyArgs),
          include: { seller: true },
        }),
      sortCfg: ITEM_SORT_CFG,
      cursorDefaults: ITEM_CURSOR_DEFAULTS,
      where,
      orderByRaw: orderBy,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
      mapRow: item => ({
        id: item.id,
        sellerId: item.sellerId,
        name: item.name,
        description: item.description,
        imageUrl: item.imageUrl,
        price: item.price.toString(),
        currency: item.currency,
        status: item.status,
        createdAt: item.createdAt,
        soldAt: item.soldAt ?? undefined,
      }),
    });
    logger.info('item.list.success.cursor', {
      count: result.data.length,
      nextCursor: result.cursor,
      sort,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User Items');
  }
};

export const listUserStoreItemBids = async (userId: string, req: ListItemRequest) => {
  try {
    ensurePermission('storeItemBid/OWN_READ', { allowRoles: ['USER'], ownerId: userId });
    const { query, sort, cursor, limit } = req.query;
    logger.debug('item.bid.list.start', {
      query,
      sort,
      cursor,
      limit,
    });
    const orderBy = buildOrderBy(sort, BID_SORT_CFG, BID_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset<
      Prisma.StoreItemBidWhereInput,
      Prisma.StoreItemBidGetPayload<{ include: { storeItem: true; bidder: true } }>,
      StoreIncomingBidView
    >({
      prismaFindMany: args =>
        prisma.storeItemBid.findMany({
          ...(args as Prisma.StoreItemBidFindManyArgs),
          include: { storeItem: true, bidder: true },
        }),
      sortCfg: BID_SORT_CFG,
      cursorDefaults: BID_CURSOR_DEFAULTS,
      where: { AND: [{ storeItem: { sellerId: userId } }, buildWhere({ query })] },
      orderByRaw: orderBy,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
      mapRow: bid => ({
        id: bid.id,
        storeItemId: bid.storeItem.id,
        bidderId: bid.bidderId,
        bidderUsername: bid.bidder.username,
        bidderAvatarUrl: bid.bidder.avatarUrl ?? '',
        storeItemName: bid.storeItem.name,
        storeItemDescription: bid.storeItem.description,
        storeItemImageUrl: bid.storeItem.imageUrl,
        storeItemPrice: bid.storeItem.price.toString(),
        storeItemCurrency: bid.storeItem.currency,
        bid: bid.bid.toString(),
        currency: bid.currency,
        createdAt: bid.createdAt,
        status: bid.status,
      }),
    });
    logger.info('item.bid.list.success.cursor', {
      count: result.data.length,
      nextCursor: result.cursor,
      sort,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User Store Item Bids');
  }
};

export const listUserStoreSales = async (userId: string, req: ListItemRequest) => {
  try {
    ensurePermission('storeItem/OWN_READ', { allowRoles: ['USER'], ownerId: userId });
    const { sort, cursor, limit } = req.query;
    logger.debug('sale.list.start', {
      sort,
      cursor,
      limit,
    });
    const where: Prisma.StoreSaleWhereInput = {
      AND: [{ sellerId: userId }],
    };
    const orderBy = buildOrderBy(sort, SALE_SORT_CFG, SALE_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset<
      Prisma.StoreSaleWhereInput,
      Prisma.StoreSaleGetPayload<{ include: { storeItem: true } }>,
      StoreSaleView
    >({
      prismaFindMany: args =>
        prisma.storeSale.findMany({
          ...(args as Prisma.StoreSaleFindManyArgs),
          include: { storeItem: true },
        }),
      sortCfg: SALE_SORT_CFG,
      cursorDefaults: SALE_CURSOR_DEFAULTS,
      where,
      orderByRaw: orderBy,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
      mapRow: sale => ({
        id: sale.id,
        sellerId: sale.sellerId!,
        buyerId: sale.buyerId!,
        storeItemId: sale.storeItemId,
        storeItemName: sale.storeItem.name,
        storeItemDescription: sale.storeItem.description,
        storeItemImageUrl: sale.storeItem.imageUrl,
        storeItemPrice: sale.storeItem.price.toString(),
        storeItemCurrency: sale.storeItem.currency,
        createdAt: sale.createdAt,
      }),
    });
    logger.info('sale.list.success.cursor', {
      count: result.data.length,
      nextCursor: result.cursor,
      sort,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User Store Sales');
  }
};

export const listUserStorePurchases = async (userId: string, req: ListItemRequest) => {
  try {
    ensurePermission('storeItem/OWN_READ', { allowRoles: ['USER'], ownerId: userId });
    const { sort, cursor, limit } = req.query;
    logger.debug('purchase.list.start', {
      sort,
      cursor,
      limit,
    });
    const where: Prisma.StoreSaleWhereInput = {
      AND: [{ buyerId: userId }],
    };
    const orderBy = buildOrderBy(sort, SALE_SORT_CFG, SALE_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset<
      Prisma.StoreSaleWhereInput,
      Prisma.StoreSaleGetPayload<{ include: { storeItem: true } }>,
      StoreSaleView
    >({
      prismaFindMany: args =>
        prisma.storeSale.findMany({
          ...(args as Prisma.StoreSaleFindManyArgs),
          include: { storeItem: true },
        }),
      sortCfg: SALE_SORT_CFG,
      cursorDefaults: SALE_CURSOR_DEFAULTS,
      where,
      orderByRaw: orderBy,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
      mapRow: sale => ({
        id: sale.id,
        sellerId: sale.sellerId!,
        buyerId: sale.buyerId!,
        storeItemId: sale.storeItemId,
        storeItemName: sale.storeItem.name,
        storeItemDescription: sale.storeItem.description,
        storeItemImageUrl: sale.storeItem.imageUrl,
        storeItemPrice: sale.storeItem.price.toString(),
        storeItemCurrency: sale.storeItem.currency,
        createdAt: sale.createdAt,
      }),
    });
    logger.info('purchase.list.success.cursor', {
      count: result.data.length,
      nextCursor: result.cursor,
      sort,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User Store Purchases');
  }
};
