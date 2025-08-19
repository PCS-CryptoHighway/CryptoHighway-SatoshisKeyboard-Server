import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { CreateUserCommand, UpdateUserCommand } from './user-me.types';
import { HttpError } from '../../core/types/error';
import { createUserCommandSchema, updateUserCommandSchema } from './user-me.schema';
import { validate } from '../../utils/validate';
import { prismaProblems } from '../../utils/problems';
import eventBus from '../../core/config/eventBus';
import { ListItemRequest } from '../../core/types/schema';
import { buildOrderBy, buildWhere } from '../../utils/filterParser';

export async function createAuthUser(data: CreateUserCommand) {
  try {
    validate(createUserCommandSchema, data);
    const user = await prisma.user.create({
      data,
    });
    logger.info('User created', { id: user.id, email: user.email });
    eventBus.emit('UserCreated', { userId: user.id });
    return user;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User');
  }
}

export async function getAuthUser(id: string) {
  try {
    const lastLoginAt = new Date();

    const user = await prisma.user.update({
      where: { id },
      data: { lastLoginAt },
    });

    logger.info('User login and fetched', { user });
    return user;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User');
  }
}

export async function updateAuthUser(data: UpdateUserCommand) {
  const { id, ...updateFields } = data;
  try {
    validate(updateUserCommandSchema, data);
    const user = await prisma.user.update({
      where: { id },
      data: updateFields,
    });
    logger.info('User updated', { id, email: user.email });
    return user;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User');
  }
}

export async function deleteAuthUser(id: string) {
  try {
    await prisma.user.delete({ where: { id: id } });
    logger.info('User deleted', { id });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User');
  }
}

export async function getUserItems(req: ListItemRequest, userId: string) {
  try {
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
    const [userItemsWithDetails, totalItems] = await Promise.all([
      prisma.userItem.findMany({
        where,
        orderBy,
        include: {
          item: true,
        },
        skip: (page - 1) * size,
        take: size,
      }),
      prisma.userItem.count({ where }),
    ]);
    const items = userItemsWithDetails.map(userItem => ({
      ...userItem.item,
      quantity: userItem.quantity,
    }));
    const totalPages = Math.ceil(totalItems / size);

    return {
      data: items,
      page,
      size,
      totalItems,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User Items');
  }
}

export async function getUserWallet(id: string) {
  try {
    console.log('Wallet getiriliyor');
    const wallet = await prisma.wallet.findUnique({
      where: { userId: id },
    });
    console.log('Wallet -> ', wallet);
    return wallet;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User');
  }
}
