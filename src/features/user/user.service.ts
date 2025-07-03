import { Prisma } from '@prisma/client';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { CreateUserCommand } from './user.types';
import { HttpError } from '../../core/types/error'; // Yolu kendi dosya yapına göre güncelle!
import { CreateUserCommandSchema } from './user.schema';
import { validate } from '../../utils/validate';

export async function createUser(data: CreateUserCommand) {
  try {
    validate(CreateUserCommandSchema, data);
    const user = await prisma.user.create({
      data,
    });
    logger.info('User created', { id: user.id, email: user.email });
    return user;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      logger.warn('User creation failed: duplicate key', {
        target: error.meta?.target,
        data,
      });
      throw new HttpError(409, 'User already exists', { target: error.meta?.target });
    }
    if (error instanceof HttpError) throw error;
    logger.error('User creation failed', { error, data });
    throw new HttpError(500, 'Internal server error', { error });
  }
}
