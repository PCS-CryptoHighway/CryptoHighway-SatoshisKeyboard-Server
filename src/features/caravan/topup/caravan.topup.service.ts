import prisma from '../../../core/config/db';
import logger from '../../../core/config/logger';
import { ErrorCode, HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import { CreateTopUpCommand, UpdateTopUpCommand } from './caravan.topup.types';
import { ListItemRequest } from '../../../core/types/schema';
import { createTopUpCommandSchema, updateTopUpCommandSchema } from './caravan.topup.schema';
import { ListResult, PageResult } from '../../../core/rest/result';
import { Prisma, TopUp } from '@prisma/client';
import { ensurePermission } from '../../../core/services/permission.service';
import { buildOrderBy, dotOrder, toCursorOrderSpec } from '../../../utils/order-by';
import { decodeCursor, encodeCursor } from '../../../utils/keyset-helpers';
import { CARAVAN_TOPUP_SORT_CFG, CARAVAN_TOPUP_CURSOR_DEFAULTS } from './caravan.topup.config';
import {
  buildKeysetWhereGeneric,
  normalizeCursorPayload,
  pickCursorFromRow,
} from '../../../utils/keyset-where';
import { buildWhere } from '../../../utils/filter-parser';

/** TopUp oluşturma use-case'i. */
export const createTopUp = async (data: CreateTopUpCommand) => {
  try {
    ensurePermission('topup/CREATE', { allowRoles: ['ADMIN'] });
    logger.debug('topup.create.start', { data });
    createTopUpCommandSchema.parse(data);
    const topUp = await prisma.topUp.create({ data });
    logger.info('topup.create.success', { id: topUp.id });
    return topUp;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'TopUp');
  }
};

/** TopUp güncelleme use-case'i. */
export const updateTopUp = async (data: UpdateTopUpCommand) => {
  try {
    ensurePermission('topup/UPDATE', { allowRoles: ['ADMIN'] });

    logger.debug('topup.update.start', { id: data.id });
    updateTopUpCommandSchema.parse(data);
    const { id, ...updateData } = data;
    const topUp = await prisma.topUp.update({
      where: { id },
      data: updateData,
    });
    logger.info('topup.update.success', { id: topUp.id });
    return topUp;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'TopUp');
  }
};

/** TopUp silme use-case'i. */
export const deleteTopUp = async (id: string) => {
  try {
    ensurePermission('topup/DELETE', { allowRoles: ['ADMIN'] });

    logger.debug('topup.delete.start', { id });
    await prisma.topUp.delete({ where: { id } });
    logger.info('topup.delete.success', { id });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'TopUp');
  }
};

/** Tekil TopUp sorgusu. */
export const getTopUp = async (id: string) => {
  try {
    ensurePermission('topup/READ', { allowRoles: ['ADMIN', 'USER'] });
    logger.debug('topup.get.start', { id });
    const topUp = await prisma.topUp.findUnique({ where: { id } });
    if (!topUp)
      throw new HttpError(404, `TopUp id:${id} not found`, undefined, ErrorCode.ENTITY_NOT_FOUND);
    return topUp;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'TopUp');
  }
};

export const listTopUp = async (req: ListItemRequest) => {
  try {
    ensurePermission('topup/QUERY', { allowRoles: ['ADMIN', 'USER'] });
    const { cursor, limit, query } = req.query;
    logger.debug('topup.list.start', { cursor, limit });
    const baseWhere = buildWhere({
      query,
      searchFields: [],
    });
    const orderByRaw = buildOrderBy(
      undefined,
      CARAVAN_TOPUP_SORT_CFG,
      CARAVAN_TOPUP_CURSOR_DEFAULTS,
    );

    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset({
      where: baseWhere,
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
    });
    logger.info('topup.list.success', {
      count: result.data.length,
      nextCursor: result.cursor,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'TopUp');
  }
};

async function listWithCursorKeyset(args: {
  where: Prisma.TopUpWhereInput;
  orderByRaw: { [key: string]: 'asc' | 'desc' }[];
  cursor?: string;
  limit: number;
}) {
  const now = new Date();
  // 1) Page-based sort → cursor-friendly spec
  const orderSpec = toCursorOrderSpec(
    args.orderByRaw,
    CARAVAN_TOPUP_SORT_CFG,
    CARAVAN_TOPUP_CURSOR_DEFAULTS,
  );

  // 2) Cursor’ı decode et ve tiplerine çevir
  const rawPayload = decodeCursor<Record<string, unknown>>(args.cursor);
  const after = normalizeCursorPayload(rawPayload, CARAVAN_TOPUP_SORT_CFG);

  // 3) Keyset WHERE (N alanlı lexicographic)
  const keysetWhere = buildKeysetWhereGeneric(after, orderSpec);

  // 4) Prisma orderBy (dot-path)
  const orderBy = orderSpec.map(o => dotOrder(o.key, o.dir)) as any;

  const rows = await prisma.topUp.findMany({
    where: {
      AND: [args.where, keysetWhere],
    },
    orderBy, // ← artık dotOrder ile nested
    take: args.limit,
    include: {
      StoreProduct: true,
    },
  });

  // 5) Next cursor (satırdan alanları topla → encode)
  const last = rows[rows.length - 1];
  const nextCursor = last ? encodeCursor(pickCursorFromRow(last, orderSpec)) : undefined;
  const items = rows.map(row => ({
    id: row.id,
    toCurrency: row.toCurrency,
    toAmount: row.toAmount,
    fiatAmount: row.StoreProduct.fiatAmount,
    fiatCurrency: row.StoreProduct.fiatCurrency,
    googleProductId: row.StoreProduct.googleProductId,
    appleProductId: row.StoreProduct.appleProductId,
  }));
  return {
    data: items,
    cursor: nextCursor,
    limit: args.limit,
  };
}
