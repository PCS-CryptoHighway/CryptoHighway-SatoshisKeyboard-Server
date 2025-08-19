import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { CreateUserCommand, UpdateUserCommand } from './user-me.types';
import { HttpError } from '../../core/types/error';
import { createUserCommandSchema, updateUserCommandSchema } from './user-me.schema';
import { validate } from '../../utils/validate';
import { prismaProblems } from '../../utils/problems';
import eventBus from '../../core/config/eventBus';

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

export async function getUserItems(id: string) {
  try {
    const userItemsWithDetails = await prisma.userItem.findMany({
      where: {
        userId: id,
      },
      include: {
        item: true,
      },
    });
    const userItems = userItemsWithDetails.map(userItem => ({
      ...userItem.item,
      quantity: userItem.quantity,
    }));
    return userItems;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User');
  }
}

export async function getUserWallet(id: string) {
  try {
    const wallet = await prisma.wallet.findUnique({
      where: { userId: id },
    });
    return wallet;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User');
  }
}
