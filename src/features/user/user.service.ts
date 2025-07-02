import { Prisma } from '@prisma/client';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { CreateUserCommand } from './user.types';
import { HttpError } from '../../core/types/error'; // Yolu kendi dosya yapına göre güncelle!

export async function createUser(data: CreateUserCommand) {
  try {
    const user = await prisma.user.create({
      data,
    });

    logger.info('User created', { id: user.id, email: user.email });
    return user;
  } catch (error) {
    // Duplicate (unique constraint) violation
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      logger.warn('User creation failed: duplicate key', {
        target: error.meta?.target,
        data,
      });
      // HttpError ile özel bir hata fırlat
      throw new HttpError(409, 'User already exists', { target: error.meta?.target });
    }

    logger.error('User creation failed', { error, data });
    throw new HttpError(500, 'Internal server error', { error });
  }
}
