import { ListItemRequest } from '../../../core/types/schema';
import { ErrorCode, HttpError } from '../../../core/types/error';
import { ensurePermission } from '../../../core/services/permission.service';
import { prismaProblems } from '../../../utils/problems';
import prisma, { Tx } from '../../../core/config/db';
import { StoreIncomingBidView, StoreUserBidView } from './user.store.types';
import { NotificationTopic, Prisma, StoreItemStatus } from '@prisma/client';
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
import { soldoutUserItemReservation, transferUserItem } from '../item/user.item.service';
import { releaseFunds, transferOneToOneFunds } from '../../wallet/wallet.service';
import { emitPurchaseCompleted } from '../../store/item/store.item.event';
import { sendNotificationEvent } from '../../notification/notification.queue';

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
        storeItemQuantity: bid.storeItem.quantity,
        bid: bid.bid.toString(),
        currency: bid.currency,
        createdAt: bid.createdAt,
        status: bid.status,
        note: bid.note ?? undefined,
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
      AND: [{ sellerId: userId }, { status: 'ACTIVE', ...buildWhere({ query }) }],
    };
    const orderBy = buildOrderBy(sort, ITEM_SORT_CFG, ITEM_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset({
      prismaFindMany: prisma.storeItem.findMany,
      sortCfg: ITEM_SORT_CFG,
      cursorDefaults: ITEM_CURSOR_DEFAULTS,
      where,
      orderByRaw: orderBy,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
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
        storeItemQuantity: bid.storeItem.quantity,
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
        note: bid.note ?? undefined,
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

export const getStoreItemBid = async (db: Tx = prisma, storeItemBidId: string) => {
  try {
    const bid = await db.storeItemBid.findUnique({
      where: { id: storeItemBidId },
      include: { storeItem: true, bidder: true },
    });
    if (!bid) {
      throw new HttpError(404, 'Store item bid not found', undefined, ErrorCode.ENTITY_NOT_FOUND);
    }
    ensurePermission('storeItemBid/OWN_READ', {
      allowRoles: ['USER'],
      ownerId: bid.storeItem.sellerId,
    });
    const bidView: StoreIncomingBidView = {
      id: bid.id,
      storeItemId: bid.storeItem.id,
      storeItemQuantity: bid.storeItem.quantity,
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
      note: bid.note ?? undefined,
    };
    return bidView;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Store Item Bid');
  }
};

export const listUserStoreSales = async (userId: string, req: ListItemRequest) => {
  try {
    ensurePermission('storeItem/OWN_READ', { allowRoles: ['USER'], ownerId: userId });
    const { sort, cursor, limit, query } = req.query;
    logger.debug('sale.list.start', {
      sort,
      cursor,
      limit,
      query,
    });
    const where: Prisma.StoreSaleWhereInput = {
      AND: [{ sellerId: userId }, buildWhere({ query })],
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
        storeItemQuantity: sale.storeItem.quantity,
        storeItemSoldPrice: sale.storeItem.soldPrice?.toString(),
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
    const { sort, cursor, limit, query } = req.query;
    logger.debug('purchase.list.start', {
      sort,
      cursor,
      limit,
      query,
    });
    const where: Prisma.StoreSaleWhereInput = {
      AND: [{ buyerId: userId }, buildWhere({ query })],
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
        storeItemQuantity: sale.storeItem.quantity,
        storeItemSoldPrice: sale.storeItem.soldPrice?.toString(),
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

export const acceptStoreItemBid = async (storeItemBidId: string): Promise<StoreIncomingBidView> => {
  try {
    const result = await prisma.$transaction(async tx => {
      const bid = await tx.storeItemBid.updateManyAndReturn({
        where: { id: storeItemBidId, status: 'PLACED' },
        data: { status: 'ACCEPTED' },
        include: { storeItem: true, bidder: true },
      });
      if (bid.length !== 1) throw new HttpError(409, 'Bid is not PLACED');
      const updatedBid = bid[0];
      const data = await tx.storeItem.updateManyAndReturn({
        where: { id: updatedBid.storeItem.id, status: StoreItemStatus.ACTIVE },
        data: { status: StoreItemStatus.SOLD, soldAt: new Date(), soldPrice: updatedBid.bid },
        select: {
          id: true,
          sellerId: true,
          userItemId: true,
          itemId: true,
          quantity: true,
          price: true,
          currency: true,
        },
      });
      if (data.length !== 1) throw new HttpError(409, 'Item is no longer available');
      ensurePermission('storeItem/OWN_ACCEPT_BID', {
        allowRoles: ['USER'],
        ownerId: updatedBid.storeItem.sellerId,
      });
      const updatedStoreItem = data[0];
      await soldoutUserItemReservation(tx, updatedStoreItem.id);
      await transferUserItem(tx, {
        fromUserItemId: updatedStoreItem.userItemId,
        toUserId: updatedBid.bidderId,
        itemId: updatedStoreItem.itemId,
        quantity: updatedStoreItem.quantity,
      });
      await transferOneToOneFunds(tx, {
        fromUserId: updatedBid.bidderId,
        toUserId: updatedStoreItem.sellerId,
        currency: updatedBid.currency,
        amount: updatedBid.bid,
        source: 'RESERVED',
      });
      return {
        data: {
          id: updatedBid.id,
          storeItemId: updatedBid.storeItem.id,
          storeItemQuantity: updatedBid.storeItem.quantity,
          bidderId: updatedBid.bidderId,
          bidderUsername: updatedBid.bidder.username,
          bidderAvatarUrl: updatedBid.bidder.avatarUrl ?? '',
          storeItemName: updatedBid.storeItem.name,
          storeItemDescription: updatedBid.storeItem.description,
          storeItemImageUrl: updatedBid.storeItem.imageUrl,
          storeItemPrice: updatedBid.storeItem.price.toString(),
          storeItemCurrency: updatedBid.storeItem.currency,
          bid: updatedBid.bid.toString(),
          currency: updatedBid.currency,
          createdAt: updatedBid.createdAt,
          status: updatedBid.status,
          note: updatedBid.note ?? undefined,
        },
        sellerId: updatedStoreItem.sellerId,
      };
    });
    logger.info('storeItem.bid.accept.success', { storeItemBidId });
    emitPurchaseCompleted({
      storeItemId: result.data.storeItemId,
      buyerId: result.data.bidderId,
      sellerId: result.sellerId,
    });
    void sendNotificationEvent({
      userId: result.data.bidderId, // Alıcı: Teklifi Yapan
      topic: NotificationTopic.MARKETPLACE,
      templateKey: 'store_bid_accepted',
      data: {
        name: result.data.storeItemName,
        price: result.data.bid,
        currency: result.data.currency,
        imageUrl: result.data.storeItemImageUrl,
        path: 'my-bid',
      },
    });
    return result.data;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Store Item Bid');
  }
};

export const rejectStoreItemBid = async (storeItemBidId: string): Promise<StoreIncomingBidView> => {
  try {
    const result = await prisma.$transaction(async tx => {
      const bid = await tx.storeItemBid.updateManyAndReturn({
        where: { id: storeItemBidId, status: 'PLACED' },
        data: { status: 'REJECTED' },
        include: { storeItem: true, bidder: true },
      });
      if (bid.length !== 1) throw new HttpError(409, 'Bid is not PLACED');
      const updatedBid = bid[0];
      ensurePermission('storeItem/OWN_REJECT_BID', {
        allowRoles: ['USER'],
        ownerId: updatedBid.storeItem.sellerId,
      });
      await releaseFunds(tx, {
        userId: updatedBid.bidderId,
        currency: updatedBid.currency,
        amount: updatedBid.bid,
      });
      return {
        id: updatedBid.id,
        storeItemId: updatedBid.storeItem.id,
        storeItemQuantity: updatedBid.storeItem.quantity,
        bidderId: updatedBid.bidderId,
        bidderUsername: updatedBid.bidder.username,
        bidderAvatarUrl: updatedBid.bidder.avatarUrl ?? '',
        storeItemName: updatedBid.storeItem.name,
        storeItemDescription: updatedBid.storeItem.description,
        storeItemImageUrl: updatedBid.storeItem.imageUrl,
        storeItemPrice: updatedBid.storeItem.price.toString(),
        storeItemCurrency: updatedBid.storeItem.currency,
        bid: updatedBid.bid.toString(),
        currency: updatedBid.currency,
        createdAt: updatedBid.createdAt,
        status: updatedBid.status,
        note: updatedBid.note ?? undefined,
      };
    });
    void sendNotificationEvent({
      userId: result.bidderId,
      topic: NotificationTopic.MARKETPLACE,
      templateKey: 'store_bid_rejected',
      data: {
        name: result.storeItemName,
        price: result.bid,
        currency: result.currency,
        imageUrl: result.storeItemImageUrl,
        path: 'my-bid',
      },
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Store Item Bid');
  }
};

export const pendingStoreItemBid = async (
  storeItemBidId: string,
): Promise<StoreIncomingBidView> => {
  try {
    const result = await prisma.$transaction(async tx => {
      const bid = await tx.storeItemBid.updateManyAndReturn({
        where: { id: storeItemBidId, status: 'PLACED' },
        data: { status: 'PENDING' },
        include: { storeItem: true, bidder: true },
      });
      if (bid.length !== 1) throw new HttpError(409, 'Bid is not PLACED');
      const updatedBid = bid[0];
      ensurePermission('storeItem/OWN_PENDING_BID', {
        allowRoles: ['USER'],
        ownerId: updatedBid.storeItem.sellerId,
      });
      return {
        id: updatedBid.id,
        storeItemId: updatedBid.storeItem.id,
        storeItemQuantity: updatedBid.storeItem.quantity,
        bidderId: updatedBid.bidderId,
        bidderUsername: updatedBid.bidder.username,
        bidderAvatarUrl: updatedBid.bidder.avatarUrl ?? '',
        storeItemName: updatedBid.storeItem.name,
        storeItemDescription: updatedBid.storeItem.description,
        storeItemImageUrl: updatedBid.storeItem.imageUrl,
        storeItemPrice: updatedBid.storeItem.price.toString(),
        storeItemCurrency: updatedBid.storeItem.currency,
        bid: updatedBid.bid.toString(),
        currency: updatedBid.currency,
        createdAt: updatedBid.createdAt,
        status: updatedBid.status,
        note: updatedBid.note ?? undefined,
      };
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Store Item Bid');
  }
};

export const cancelStoreItemBid = async (storeItemBidId: string): Promise<StoreUserBidView> => {
  try {
    const result = await prisma.$transaction(async tx => {
      const bid = await tx.storeItemBid.updateManyAndReturn({
        where: { id: storeItemBidId, status: 'PLACED' },
        data: { status: 'CANCELLED' },
        include: { storeItem: true },
      });
      if (bid.length !== 1) throw new HttpError(409, 'Bid is not PLACED');
      const updatedBid = bid[0];
      ensurePermission('storeItem/OWN_CANCEL_BID', {
        allowRoles: ['USER'],
        ownerId: updatedBid.bidderId,
      });
      await releaseFunds(tx, {
        userId: updatedBid.bidderId,
        currency: updatedBid.currency,
        amount: updatedBid.bid,
      });
      return {
        id: updatedBid.id,
        storeItemId: updatedBid.storeItem.id,
        storeItemQuantity: updatedBid.storeItem.quantity,
        storeItemName: updatedBid.storeItem.name,
        storeItemDescription: updatedBid.storeItem.description,
        storeItemImageUrl: updatedBid.storeItem.imageUrl,
        storeItemPrice: updatedBid.storeItem.price.toString(),
        storeItemCurrency: updatedBid.storeItem.currency,
        bid: updatedBid.bid.toString(),
        currency: updatedBid.currency,
        createdAt: updatedBid.createdAt,
        status: updatedBid.status,
        note: updatedBid.note ?? undefined,
      };
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Store Item Bid');
  }
};
