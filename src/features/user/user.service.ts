import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { CreateUserCommand, UpdateUserCommand } from './user.types';
import { HttpError } from '../../core/types/error';
import { updateUserCommandSchema } from './user.schema';
import { validate } from '../../utils/validate';
import { prismaProblems } from '../../utils/problems';
import { ListItemRequest } from '../../core/types/schema';
import { Prisma } from '@prisma/client';
import { ensurePermission } from '../../core/services/permission.service';
import { assignRole } from '../role/role.service';
import { createWallet } from '../wallet/wallet.service';
import { buildWhere } from '../../utils/filter-parser';
import { buildOrderBy, toCursorOrderSpec } from '../../utils/order-by';
import {
  USER_CURSOR_DEFAULTS,
  USER_ITEM_CURSOR_DEFAULTS,
  USER_ITEM_SORT_CFG,
  USER_SORT_CFG,
} from './user.config';
import { decodeCursor, encodeCursor } from '../../utils/keyset-helpers';
import {
  buildKeysetWhereGeneric,
  normalizeCursorPayload,
  pickCursorFromRow,
} from '../../utils/keyset-where';

/** Kimliği doğrulanmış kullanıcıyı oluşturur. */
export async function createUser(data: CreateUserCommand) {
  try {
    logger.info('user.create.start', { data });
    return await prisma.$transaction(async tx => {
      const user = await tx.user.create({
        data,
      });
      logger.info('user.created', { user });
      await assignRole({ userId: user.id, roleName: 'USER', assignedBy: user.id }, tx);
      await createWallet(user.id, tx);
      logger.info('user.create.end');
      return { data: user };
    });
  } catch (error) {
    console.log(error);
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User');
  }
}

/** Kimliği doğrulanmış kullanıcıyı getirir ve lastLoginAt alanını günceller. */
export async function getUser(id: string) {
  try {
    logger.debug('user.get_auth.start', { id });
    const lastLoginAt = new Date();
    const user = await prisma.user.update({
      where: { id },
      data: { lastLoginAt },
    });
    ensurePermission('user/OWN_READ', { allowRoles: ['USER'], ownerId: id });
    logger.info('user.get_auth.success', { id: user.id, lastLoginAt });
    return { data: user };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User');
  }
}

/** Kimliği doğrulanmış kullanıcıyı günceller. */
export async function updateUser(data: UpdateUserCommand) {
  const { id, ...updateFields } = data;
  try {
    ensurePermission('user/OWN_UPDATE', { allowRoles: ['USER'], ownerId: id });
    logger.debug('user.update.start', { id });
    validate(updateUserCommandSchema, data);
    const user = await prisma.user.update({
      where: { id },
      data: updateFields,
    });
    logger.info('user.update.success', { id, email: user.email });
    return { data: user };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User');
  }
}

/** Kimliği doğrulanmış kullanıcıyı siler. */
export async function deleteUser(id: string) {
  try {
    ensurePermission('user/OWN_DELETE', { allowRoles: ['USER'], ownerId: id });
    logger.debug('user.delete.start', { id });
    await prisma.user.delete({ where: { id: id } });
    logger.info('user.delete.success', { id });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User');
  }
}

async function listUserWithCursorKeyset(args: {
  where: Prisma.UserWhereInput;
  orderByRaw: { [key: string]: 'asc' | 'desc' }[];
  cursor?: string;
  limit: number;
}) {
  // 1) Page-based sort → cursor-friendly spec
  const orderSpec = toCursorOrderSpec(args.orderByRaw, USER_SORT_CFG, USER_CURSOR_DEFAULTS);

  // 2) Cursor’ı decode et ve tiplerine çevir
  const rawPayload = decodeCursor<Record<string, unknown>>(args.cursor);
  const after = normalizeCursorPayload(rawPayload, USER_SORT_CFG);

  // 3) Keyset WHERE (N alanlı lexicographic)
  const keysetWhere = buildKeysetWhereGeneric(after, orderSpec);

  // 4) Prisma orderBy (dot-path)
  const orderBy = orderSpec.map(o => ({ [o.key]: o.dir })) as any;

  const rows = await prisma.user.findMany({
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

/** Kullanıcının item'larını listeler (paged/list). */
export async function listUsers(req: ListItemRequest) {
  try {
    const { search, query, cursor, limit, sort } = req.query;
    ensurePermission('user/QUERY');
    logger.debug('user.list.start', {
      search,
      query,
      cursor,
      limit,
      sort,
    });
    const baseWhere = buildWhere({
      search,
      query,
      searchFields: [],
    });
    const where = {
      ...baseWhere,
    };
    const orderByRaw = buildOrderBy(sort, USER_SORT_CFG, USER_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listUserWithCursorKeyset({
      where,
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
    });
    logger.info('user.list.success.cursor', {
      result,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User');
  }
}

async function listWithCursorKeyset(args: {
  where: Prisma.UserItemWhereInput;
  orderByRaw: { [key: string]: 'asc' | 'desc' }[];
  cursor?: string;
  limit: number;
}) {
  // 1) Page-based sort → cursor-friendly spec
  const orderSpec = toCursorOrderSpec(
    args.orderByRaw,
    USER_ITEM_SORT_CFG,
    USER_ITEM_CURSOR_DEFAULTS,
  );

  // 2) Cursor’ı decode et ve tiplerine çevir
  const rawPayload = decodeCursor<Record<string, unknown>>(args.cursor);
  const after = normalizeCursorPayload(rawPayload, USER_ITEM_SORT_CFG);

  // 3) Keyset WHERE (N alanlı lexicographic)
  const keysetWhere = buildKeysetWhereGeneric(after, orderSpec);

  // 4) Prisma orderBy (dot-path)
  const orderBy = orderSpec.map(o => ({ [o.key]: o.dir })) as any;

  const rows = await prisma.userItem.findMany({
    where: { AND: [args.where, keysetWhere] },
    orderBy,
    take: args.limit,
    include: {
      item: {
        include: {
          game: true,
          category: true,
        },
      },
    },
  });

  // 5) Next cursor (satırdan alanları topla → encode)
  const last = rows[rows.length - 1];
  const nextCursor = last ? encodeCursor(pickCursorFromRow(last, orderSpec)) : undefined;
  const data = rows.map(item => ({
    id: item.id,
    userId: item.userId,
    name: item.item.name,
    description: item.item.description,
    imageUrl: item.item.imageUrl,
    game: item.item.game.name,
    category: item.item.category.name,
    status: item.status,
    createdAt: item.createdAt,
  }));
  return {
    data,
    cursor: nextCursor,
    limit: args.limit,
  };
}

/** Kullanıcının item'larını listeler (paged/list). */
export async function getUserItems(req: ListItemRequest, userId: string) {
  try {
    const { search, query, cursor, limit, sort } = req.query;
    ensurePermission('item/OWN_READ', { allowRoles: ['USER'], ownerId: userId });
    logger.debug('user.items.list.start', {
      userId,
      cursor,
      limit,
      sort,
    });
    const baseWhere = buildWhere({
      search,
      query,
      searchFields: [],
    });
    const where = {
      ...baseWhere,
      userId: userId,
    };
    const orderByRaw = buildOrderBy(sort, USER_ITEM_SORT_CFG, USER_ITEM_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset({
      where,
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
    });
    logger.info('user.items.list.success.cursor', {
      result,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User Items');
  }
}

/** Kullanıcının cüzdanını getirir. */
export async function getUserWallet(id: string) {
  try {
    ensurePermission('user/OWN_READ', { allowRoles: ['USER'], ownerId: id });
    logger.debug('user.wallet.get.start', { id });
    let wallet = await prisma.wallet.findUnique({
      where: { userId: id },
    });
    if (!wallet) {
      wallet = await createWallet(id);
    }
    logger.info('user.wallet.get.success', { id, found: Boolean(wallet) });
    return { data: wallet };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User');
  }
}
