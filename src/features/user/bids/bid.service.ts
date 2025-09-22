import prisma from '../../../core/config/db';
import logger from '../../../core/config/logger';
import { ensurePermission } from '../../../core/services/permission.service';
import { HttpError } from '../../../core/types/error';
import { ListItemRequest } from '../../../core/types/schema';
import { buildWhere } from '../../../utils/filter-parser';
import { decodeCursor, encodeCursor } from '../../../utils/keyset-helpers';
import {
  buildKeysetWhereGeneric,
  normalizeCursorPayload,
  pickCursorFromRow,
} from '../../../utils/keyset-where';
import { buildOrderBy, toCursorOrderSpec } from '../../../utils/order-by';
import { prismaProblems } from '../../../utils/problems';
import { BID_CURSOR_DEFAULTS, BID_SORT_CFG } from './bid.config';
import { Prisma } from '@prisma/client';
import { StoreItemBidView } from './bid.types';

async function listWithCursorKeyset(args: {
  where: Prisma.StoreItemBidWhereInput;
  orderByRaw: { [key: string]: 'asc' | 'desc' }[];
  cursor?: string;
  limit: number;
}) {
  // 1) Page-based sort → cursor-friendly spec
  const orderSpec = toCursorOrderSpec(args.orderByRaw, BID_SORT_CFG, BID_CURSOR_DEFAULTS);

  // 2) Cursor’ı decode et ve tiplerine çevir
  const rawPayload = decodeCursor<Record<string, unknown>>(args.cursor);
  const after = normalizeCursorPayload(rawPayload, BID_SORT_CFG);

  // 3) Keyset WHERE (N alanlı lexicographic)
  const keysetWhere = buildKeysetWhereGeneric(after, orderSpec);

  // 4) Prisma orderBy (dot-path)
  const orderBy = orderSpec.map(o => ({ [o.key]: o.dir })) as any;

  const rows = await prisma.storeItemBid.findMany({
    where: { AND: [args.where, keysetWhere] },
    orderBy,
    take: args.limit,
    include: {
      storeItem: true,
    },
  });

  // 5) Next cursor (satırdan alanları topla → encode)
  const last = rows[rows.length - 1];
  const nextCursor = last ? encodeCursor(pickCursorFromRow(last, orderSpec)) : undefined;
  const bidViews: StoreItemBidView[] = rows.map(bid => ({
    id: bid.id,
    itemId: bid.storeItem.id,
    itemName: bid.storeItem.name,
    itemDescription: bid.storeItem.description,
    itemImageUrl: bid.storeItem.imageUrl,
    itemPrice: bid.storeItem.price.toString(),
    bid: bid.bid.toString(),
    currency: bid.currency,
    createdAt: bid.createdAt,
    updatedAt: bid.updatedAt,
    status: bid.status,
  }));
  return {
    data: bidViews,
    cursor: nextCursor,
    limit: args.limit,
  };
}

export const listBid = async (userId: string, req: ListItemRequest) => {
  try {
    ensurePermission('bid/OWN_READ', { allowRoles: ['USER'], ownerId: userId });
    const { query, sort, cursor, limit } = req.query;
    const where = buildWhere({
      query,
    });
    const orderBy = buildOrderBy(sort, BID_SORT_CFG, BID_CURSOR_DEFAULTS);

    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset({
      where,
      orderByRaw: orderBy,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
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
