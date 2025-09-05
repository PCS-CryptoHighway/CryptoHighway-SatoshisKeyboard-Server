import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { CreateUserCommand, UpdateUserCommand } from './user.types';
import { HttpError } from '../../core/types/error';
import { updateUserCommandSchema } from './user.schema';
import { validate } from '../../utils/validate';
import { prismaProblems } from '../../utils/problems';
import { ListItemRequest } from '../../core/types/schema';
import { buildOrderBy, buildWhere } from '../../utils/filterParser';
import { ListResult, PageResult } from '../../core/rest/result';
import { Item } from '@prisma/client';
import { ensurePermission } from '../../core/services/permission.service';
import { assignRole } from '../role/role.service';
import { createWallet } from '../wallet/wallet.service';

/** Kimliği doğrulanmış kullanıcıyı oluşturur. */
export async function createUser(data: CreateUserCommand) {
  try {
    logger.info('user.create.start', { ...data });
    return prisma.$transaction(async tx => {
      const user = await tx.user.create({
        data,
      });
      logger.info('user.created', { user });
      await assignRole(tx, { userId: user.id, roleName: 'USER', assignedBy: user.id });
      logger.info('role.assigned');
      await createWallet(user.id);
      logger.info('wallet.created');
      logger.info('user.create.end');
      return user;
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User');
  }
}

/** Kimliği doğrulanmış kullanıcıyı getirir ve lastLoginAt alanını günceller. */
export async function getUser(id: string) {
  try {
    ensurePermission('user/OWN_READ', { allowRoles: ['USER'], ownerId: id });
    logger.debug('user.get_auth.start', { id });
    const lastLoginAt = new Date();

    const user = await prisma.user.update({
      where: { id },
      data: { lastLoginAt },
    });

    logger.info('user.get_auth.success', { id: user.id, lastLoginAt });
    return user;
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
    return user;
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

/** Kullanıcının item'larını listeler (paged/list). */
export async function getUserItems(
  req: ListItemRequest,
  userId: string,
): Promise<ListResult<Item> | PageResult<Item>> {
  try {
    ensurePermission('user/OWN_ITEM_READ', { allowRoles: ['USER'], ownerId: userId });
    logger.debug('user.items.list.start', {
      userId,
      page: req.query.page,
      size: req.query.size,
      sort: req.query.sort,
    });
    const { search, query, page, size, sort } = req.query;
    const baseWhere = buildWhere({
      search,
      query,
      searchFields: [],
    });
    const where = {
      ...baseWhere,
      userId: userId,
    };
    const orderBy = buildOrderBy(sort);
    const isPaged = page !== undefined && size !== undefined;
    const [userItemsWithDetails, totalItems] = await Promise.all([
      prisma.userItem.findMany({
        where,
        orderBy,
        include: {
          item: true,
        },
        ...(isPaged ? { skip: (page! - 1) * size!, take: size! } : {}),
      }),
      prisma.userItem.count({ where }),
    ]);
    const items = userItemsWithDetails.map(userItem => ({
      ...userItem.item,
      quantity: userItem.quantity,
    }));
    if (isPaged) {
      const safeSize = Math.max(size!, 1);
      const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));

      const pageResult: PageResult<Item> = {
        data: items,
        page: page!,
        size: safeSize,
        totalItems,
        totalPages,
        hasNextPage: page! < totalPages,
        hasPrevPage: page! > 1,
      };
      return pageResult;
    }

    const listResult: ListResult<Item> = {
      data: items,
      totalItems,
    };
    logger.info('user.items.list.success', { userId, count: items.length, totalItems });
    return listResult;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User Items');
  }
}

/** Kullanıcının cüzdanını getirir. */
export async function getUserWallet(id: string) {
  try {
    ensurePermission('user/OWN_WALLET_READ', { allowRoles: ['USER'], ownerId: id });
    logger.debug('user.wallet.get.start', { id });
    const wallet = await prisma.wallet.findUnique({
      where: { userId: id },
    });
    logger.info('user.wallet.get.success', { id, found: Boolean(wallet) });
    return wallet;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User');
  }
}
