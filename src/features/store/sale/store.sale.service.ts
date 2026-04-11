import { Prisma } from '@prisma/client';
import prisma from '../../../core/config/db';
import logger from '../../../core/config/logger';
import { HttpError } from '../../../core/types/error';
import { ListItemRequest } from '../../../core/types/schema';
import { buildOrderBy, toCursorOrderSpec } from '../../../utils/deployment-by';
import { pickCursorFromRow } from '../../../utils/keyset-where';
import { prismaProblems } from '../../../utils/problems';
import { createStoreSaleCommandSchema } from './store.sale.schema';
import { StoreSaleView } from './store.sale.types';
import { decodeCursor } from '../../../utils/keyset-helpers';
import { normalizeCursorPayload } from '../../../utils/keyset-where';
import { buildKeysetWhereGeneric } from '../../../utils/keyset-where';
import { encodeCursor } from '../../../utils/keyset-helpers';
import { STORE_SALE_CURSOR_DEFAULTS, STORE_SALE_SORT_CFG } from './store.sale.config';
import { buildWhere } from '../../../utils/filter-parser';
import { ensurePermission } from '../../../core/services/permission.service';
import { extractSingleOwnerFilter } from './store.sale.utils';

export const createStoreSale = async (cmd: unknown) => {
  try {
    const data = createStoreSaleCommandSchema.parse(cmd);
    logger.debug('storeSale.create.start', data);
    const result = await prisma.storeSale.create({
      data: {
        sellerId: data.sellerId,
        buyerId: data.buyerId,
        storeItemId: data.storeItemId,
      },
      include: {
        storeItem: true,
      },
    });
    logger.info('storeSale.create.success', {
      storeSaleId: result.id,
      sellerId: result.sellerId,
      buyerId: result.buyerId,
      storeItemId: result.storeItemId,
    });
    const resultView: StoreSaleView = {
      id: result.id,
      sellerId: result.sellerId!,
      buyerId: result.buyerId!,
      storeItemId: result.storeItemId,
      storeItemName: result.storeItem.name,
      storeItemDescription: result.storeItem.description,
      storeItemImageUrl: result.storeItem.imageUrl,
      storeItemPrice: result.storeItem.price.toString(),
      storeItemQuantity: result.storeItem.quantity,
      storeItemSoldPrice: result.storeItem.soldPrice?.toString() ?? null,
      storeItemCurrency: result.storeItem.currency,
      createdAt: result.createdAt,
    };
    return { data: resultView };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreSale');
  }
};

async function listWithCursorKeyset(args: {
  where: Prisma.StoreSaleWhereInput;
  orderByRaw: { [key: string]: 'asc' | 'desc' }[];
  cursor?: string;
  limit: number;
}) {
  // 1) Page-based sort → cursor-friendly spec
  const orderSpec = toCursorOrderSpec(
    args.orderByRaw,
    STORE_SALE_SORT_CFG,
    STORE_SALE_CURSOR_DEFAULTS,
  );

  // 2) Cursor’ı decode et ve tiplerine çevir
  const rawPayload = decodeCursor<Record<string, unknown>>(args.cursor);
  const after = normalizeCursorPayload(rawPayload, STORE_SALE_SORT_CFG);

  // 3) Keyset WHERE (N alanlı lexicographic)
  const keysetWhere = buildKeysetWhereGeneric(after, orderSpec);

  // 4) Prisma orderBy (dot-path)
  const orderBy = orderSpec.map(o => ({ [o.key]: o.dir })) as any;

  const rows = await prisma.storeSale.findMany({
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
  logger.debug(
    'storeItem -> ',
    rows.map(row => row.storeItem),
  );
  const data: StoreSaleView[] = rows.map(row => ({
    id: row.id,
    sellerId: row.sellerId!,
    buyerId: row.buyerId!,
    storeItemId: row.storeItemId,
    storeItemName: row.storeItem.name,
    storeItemDescription: row.storeItem.description,
    storeItemImageUrl: row.storeItem.imageUrl,
    storeItemPrice: row.storeItem.price.toString(),
    storeItemQuantity: row.storeItem.quantity,
    storeItemSoldPrice: row.storeItem.soldPrice?.toString() ?? null,
    storeItemCurrency: row.storeItem.currency,
    createdAt: row.createdAt,
  }));
  return {
    data,
    cursor: nextCursor,
    limit: args.limit,
  };
}

export const listStoreSale = async (req: ListItemRequest) => {
  const { search, query, sort, cursor, limit } = req.query;

  try {
    const owner = extractSingleOwnerFilter(query);

    if (owner) {
      ensurePermission('storeSale/OWN_READ', {
        ownerId: owner.id,
        allowRoles: ['USER', 'ADMIN'],
      });
    } else {
      ensurePermission('storeSale/QUERY', { allowRoles: ['ADMIN'] });
    }

    const baseWhere = buildWhere({
      search,
      query,
      searchFields: [],
    });

    const orderByRaw = buildOrderBy(sort, STORE_SALE_SORT_CFG, STORE_SALE_CURSOR_DEFAULTS);

    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset({
      where: baseWhere,
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
    });
    logger.info('storeSale.list.success.cursor', {
      count: result.data.length,
      nextCursor: result.cursor,
      sort,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreSale');
  }
};
