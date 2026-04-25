import {
  GameCurrency,
  NotificationTopic,
  Prisma,
  StoreItemBidStatus,
  StoreItemStatus,
} from '@prisma/client';
import prisma from '../../../core/config/db';
import logger from '../../../core/config/logger';
import { ensurePermission } from '../../../core/services/permission.service';
import { rulesService } from '../../../core/services/rules.service';
import { ErrorCode, HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import { StoreItemBidCtx, StoreItemCancelCtx, StoreItemCreateCtx } from './store.item.rule';
import { bidStoreItemCommandSchema, createStoreItemCommandSchema } from './store.item.schema';
import { ListItemRequest } from '../../../core/types/schema';
import { STORE_ITEM_CURSOR_DEFAULTS, STORE_ITEM_SORT_CFG } from './store.item.config';
import { buildOrderBy } from '../../../utils/deployment-by';
import { buildWhere } from '../../../utils/filter-parser';
import { reserveFunds, transferOneToOneFunds } from '../../memoryCore/memoryCore.service';
import { emitPurchaseCompleted } from './store.item.event';
import { StoreIncomingBidView } from '../../user/store/user.store.types';
import {
  releaseUserItemReservation,
  reserveUserItemReservation,
  soldoutUserItemReservation,
  transferUserItem,
} from '../../user/item/user.item.service';
import { getUserItemById } from '../../user/item/user.item.service';
import { listWithCursorKeyset } from '../../../utils/cursor-helper';
import { sendNotificationEvent } from '../../notification/notification.queue';

export const createStoreItem = async (command: unknown) => {
  try {
    const data = createStoreItemCommandSchema.parse(command);
    logger.debug('storeItem.create.start', data);
    const result = await prisma.$transaction(async tx => {
      const userItem = await getUserItemById(tx, data.userItemId);
      ensurePermission('storeItem/OWN_CREATE', { allowRoles: ['USER'], ownerId: userItem.userId });
      const [ok, ruleErr] = await rulesService.runRules<StoreItemCreateCtx>('storeItem.create', {
        cmd: { quantity: data.quantity },
        userItem,
      });
      if (!ok) throw ruleErr;

      const created = await tx.storeItem.create({
        data: {
          userItemId: data.userItemId,
          sellerId: data.sellerId,
          currency: GameCurrency.GOLD,
          price: new Prisma.Decimal(data.price),
          quantity: data.quantity,
          note: data.note,
          itemId: userItem.itemId,
          name: userItem.name,
          description: userItem.description,
          imageUrl: userItem.imageUrl,
        },
      });

      await reserveUserItemReservation(tx, {
        userItemId: data.userItemId,
        storeItemId: created.id,
        quantity: data.quantity,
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
      await releaseUserItemReservation(tx, existing.id);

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

/**
 * Market-Buy: kullanıcı specific bir order'a tıklamadan, sadece itemCode + quantity verir.
 * Sistem en ucuz active StoreItem'lardan başlayarak (price ASC, createdAt ASC FIFO) sırayla
 * fill eder. Buyer'ın gold'u yetmezse veya yeterli aktif order kalmadıysa partial=true döner.
 *
 * UX prensibi (§28): yeni kullanıcı specific order seçemez — sadece "X adet al" ile market'e girer,
 * en ucuzunu otomatik alır. Bu sayede satmayı öğrenen kullanıcı fiyatlama ile rekabet eder.
 *
 * @param buyerId Alıcı user ID
 * @param itemCode Hedef item code (örn. "REFINEMENT_BOOST_SCROLL", "ITM_001")
 * @param level Equipment için seviye (default 0 — Standard / consumables için)
 * @param requestedQuantity İstenen toplam adet
 */
export interface MarketBuyResult {
  filledQuantity: number;
  totalGoldSpent: string;       // Decimal string (BigNumber-safe)
  orderCount: number;
  avgPrice: string;             // Decimal string
  partial: boolean;
}

export const marketBuyItem = async (
  buyerId: string,
  itemCode: string,
  level: number,
  requestedQuantity: number,
): Promise<MarketBuyResult> => {
  try {
    if (requestedQuantity <= 0) {
      throw new HttpError(400, 'Quantity must be > 0');
    }
    ensurePermission('storeItem/PURCHASE', { allowRoles: ['USER', 'ADMIN', 'SUPER_ADMIN'] });

    logger.debug('storeItem.marketBuy.start', { buyerId, itemCode, level, requestedQuantity });

    return await prisma.$transaction(async tx => {
      // 1. Item tanımını bul
      const item = await tx.item.findUnique({
        where: { itemCode },
        select: { id: true, status: true },
      });
      if (!item || item.status !== 'ACTIVE') {
        throw new HttpError(404, `Item '${itemCode}' not found or inactive`);
      }

      // 2. En ucuz ACTIVE StoreItem'ları sırala (FIFO tiebreaker: price ASC, createdAt ASC).
      //    Kullanıcının kendi sattığı orderları HARİÇ tut (seller cannot buy own).
      const candidates = await tx.storeItem.findMany({
        where: {
          status: StoreItemStatus.ACTIVE,
          itemId: item.id,
          sellerId: { not: buyerId },
          userItem: { level },
        },
        select: {
          id: true,
          sellerId: true,
          userItemId: true,
          itemId: true,
          quantity: true,
          price: true,
        },
        orderBy: [{ price: 'asc' }, { createdAt: 'asc' }],
      });

      if (candidates.length === 0) {
        return {
          filledQuantity: 0,
          totalGoldSpent: '0',
          orderCount: 0,
          avgPrice: '0',
          partial: requestedQuantity > 0,
        };
      }

      // 3. Cascading fill — quantity dolana kadar
      let filled = 0;
      let goldSpentDec = new Prisma.Decimal(0);
      let consumedOrderCount = 0;

      for (const candidate of candidates) {
        if (filled >= requestedQuantity) break;

        const remaining = requestedQuantity - filled;
        const takeQty = Math.min(candidate.quantity, remaining);
        const orderCost = candidate.price.mul(takeQty);

        // 4. Race-safe SOLD/decrement update — atomic check that order is still ACTIVE + has enough qty
        if (candidate.quantity === takeQty) {
          // Tam dolum → SOLD'a çevir
          const { count } = await tx.storeItem.updateMany({
            where: {
              id: candidate.id,
              status: StoreItemStatus.ACTIVE,
              quantity: takeQty, // double-check qty (race guard)
            },
            data: {
              status: StoreItemStatus.SOLD,
              soldAt: new Date(),
              soldPrice: candidate.price,
            },
          });
          if (count !== 1) continue; // başka bir buyer aldı, skip
          await soldoutUserItemReservation(tx, candidate.id);
        } else {
          // Partial fill → quantity decrement (StoreItem ACTIVE kalır)
          const { count } = await tx.storeItem.updateMany({
            where: {
              id: candidate.id,
              status: StoreItemStatus.ACTIVE,
              quantity: { gte: takeQty },
            },
            data: { quantity: { decrement: takeQty } },
          });
          if (count !== 1) continue; // race, skip
        }

        // 5. Item transfer (seller → buyer)
        await transferUserItem(tx, {
          fromUserItemId: candidate.userItemId,
          toUserId: buyerId,
          itemId: candidate.itemId,
          quantity: takeQty,
        });

        // 6. Gold transfer (buyer → seller). transferOneToOneFunds insufficient gold'da throw eder.
        await transferOneToOneFunds(tx, {
          fromUserId: buyerId,
          toUserId: candidate.sellerId,
          amount: orderCost,
        });

        // 7. Sayaç + notification
        filled += takeQty;
        goldSpentDec = goldSpentDec.add(orderCost);
        consumedOrderCount += 1;

        emitPurchaseCompleted({
          storeItemId: candidate.id,
          buyerId,
          sellerId: candidate.sellerId,
        });
      }

      const avgPriceDec = filled > 0
        ? goldSpentDec.div(filled)
        : new Prisma.Decimal(0);

      const result: MarketBuyResult = {
        filledQuantity: filled,
        totalGoldSpent: goldSpentDec.toString(),
        orderCount: consumedOrderCount,
        avgPrice: avgPriceDec.toFixed(2),
        partial: filled < requestedQuantity,
      };

      logger.info('storeItem.marketBuy.success', { buyerId, itemCode, level, ...result });
      return result;
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreItem');
  }
};

export const purchaseStoreItem = async (storeItemId: string, buyerId: string) => {
  try {
    logger.debug('storeItem.purchase.start', { storeItemId, buyerId });
    ensurePermission('storeItem/PURCHASE', { allowRoles: ['USER', 'ADMIN', 'SUPER_ADMIN'] });

    const result = await prisma.$transaction(async tx => {
      const item = await tx.storeItem.findUnique({
        where: { id: storeItemId },
        select: { price: true },
      });
      if (!item) throw new HttpError(404, 'Item not found');

      const data = await tx.storeItem.updateManyAndReturn({
        where: { id: storeItemId, status: StoreItemStatus.ACTIVE },
        data: {
          status: StoreItemStatus.SOLD,
          soldAt: new Date(),
          soldPrice: item.price,
        },
        select: {
          id: true,
          sellerId: true,
          userItemId: true,
          itemId: true,
          item: {
            select: {
              name: true,
              imageUrl: true,
            },
          },
          quantity: true,
          price: true,
          currency: true,
        },
      });

      if (data.length !== 1) throw new HttpError(409, 'Item is no longer available');
      const updated = data[0];
      if (updated.sellerId === buyerId) throw new HttpError(400, 'Seller cannot purchase own item');
      await soldoutUserItemReservation(tx, updated.id);
      await transferUserItem(tx, {
        fromUserItemId: updated.userItemId,
        toUserId: buyerId,
        itemId: updated.itemId,
        quantity: updated.quantity,
      });
      await transferOneToOneFunds(tx, {
        fromUserId: buyerId,
        toUserId: updated.sellerId,
        amount: updated.price,
      });
      return updated;
    });
    logger.info('storeItem.purchase.success', { storeItemId, buyerId });
    emitPurchaseCompleted({ storeItemId, buyerId, sellerId: result.sellerId });
    void sendNotificationEvent({
      userId: result.sellerId,
      topic: NotificationTopic.MARKETPLACE,
      templateKey: 'store_item_purchased',
      data: {
        price: result.price.toString(),
        name: result.item.name,
        id: result.itemId,
        currency: result.currency,
        quantity: result.quantity.toString(),
        imageUrl: result.item.imageUrl,
        path: 'sales',
      },
    });
    return;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreItem');
  }
};

export const listStoreItem = async (req: ListItemRequest) => {
  const { search, query, sort, cursor, limit } = req.query;
  try {
    logger.debug('storeItem.list.start', { search, query, sort, cursor, limit });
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

    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset({
      prismaFindMany: prisma.storeItem.findMany,
      sortCfg: STORE_ITEM_SORT_CFG,
      cursorDefaults: STORE_ITEM_CURSOR_DEFAULTS,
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
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreItem');
  }
};

export const bidStoreItem = async (command: unknown) => {
  try {
    const data = bidStoreItemCommandSchema.parse(command);
    logger.debug('storeItem.bid.start', { ...data });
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
      // Aynı kullanıcı + item için var mı diye bak
      const existingBid = await tx.storeItemBid.findFirst({
        where: {
          storeItemId: data.storeItemId,
          bidderId: data.bidderId,
        },
        include: {
          storeItem: true,
          bidder: true,
        },
      });

      let createdOrUpdated;

      if (!existingBid) {
        // İlk defa bid veriyor
        createdOrUpdated = await tx.storeItemBid.create({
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
      } else if (
        existingBid.status === StoreItemBidStatus.REJECTED ||
        existingBid.status === StoreItemBidStatus.CANCELLED
      ) {
        // Daha önce reject/cancel olmuş, tekrar bid verebilsin
        createdOrUpdated = await tx.storeItemBid.update({
          where: { id: existingBid.id },
          data: {
            bid: data.bid,
            currency: existing.currency,
            status: StoreItemBidStatus.PLACED,
            // istersen createdAt'i de yenileyebilirsin:
            createdAt: new Date(),
          },
          include: {
            storeItem: true,
            bidder: true,
          },
        });
      } else {
        // Hâlâ aktif bir bid’i var (PLACED / ACCEPTED vs.)
        throw new HttpError(409, 'You already have an active bid for this item.', undefined, ErrorCode.CONFLICT);
      }

      await reserveFunds(tx, {
        userId: data.bidderId,
        amount: data.bid,
      });

      const created = createdOrUpdated;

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
        storeItemQuantity: created.storeItem.quantity,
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

    void sendNotificationEvent({
      userId: existing.sellerId,
      topic: NotificationTopic.MARKETPLACE,
      templateKey: 'store_item_bidded',
      data: {
        price: result.bid.toString(),
        id: result.storeItemId,
        name: result.storeItemName,
        imageUrl: result.storeItemImageUrl,
        currency: result.storeItemCurrency,
        path: 'store-item-bid',
      },
    });

    return { data: result };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreItemBid');
  }
};
