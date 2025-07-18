import { Prisma } from '@prisma/client';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { CreateUserCommand, UpdateUserCommand } from './user.types';
import { HttpError } from '../../core/types/error';
import { createUserCommandSchema, updateUserCommandSchema } from './user.schema';
import { validate } from '../../utils/validate';
import transporter from '../../core/config/transporter';
import { getHtmlTemplate } from '../../utils/getVerificationHtml';
import { setCache } from '../../core/services/redis.service';
import { randomInt } from 'crypto';

export async function createAuthUser(data: CreateUserCommand) {
  try {
    validate(createUserCommandSchema, data);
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
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      logger.warn('Get user failed: user not found', { id });
      throw new HttpError(404, 'User not found', { id });
    }
    if (error instanceof HttpError) throw error;
    logger.error('Get user failed', { error, id });
    throw new HttpError(500, 'Internal server error', { error });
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
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      logger.warn('Update user failed: user not found', { id: data.id });
      throw new HttpError(404, 'User not found', { id: data.id });
    }
    if (error instanceof HttpError) throw error;
    logger.error('Update user failed', { error, id });
    throw new HttpError(500, 'Internal server error', { error });
  }
}

export async function deleteAuthUser(id: string) {
  try {
    await prisma.user.delete({ where: { id: id } });
    logger.info('User deleted', { id });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      logger.warn('Delete user failed: user not found', { id });
      throw new HttpError(404, 'User not found', { id });
    }
    if (error instanceof HttpError) throw error;
    logger.error('Delete user failed', { error, id });
    throw new HttpError(500, 'Internal server error', { error });
  }
}

export async function sendVerificationCode(email: string): Promise<void> {
  const code = String(randomInt(100000, 999999));
  await setCache(`verify:${email}`, code, 600);
  await transporter.sendMail({
    from: '"CryptoHighway" <info@seezsoft.com>',
    to: email,
    subject: 'CryptoHighway Doğrulama Kodun',
    html: getHtmlTemplate(code),
  });
  logger.info('Verification code sended ', { email: email });
}
