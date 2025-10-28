import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import { validate } from '../../utils/validate';
import logger from '../../core/config/logger';
import { ensurePermission } from '../../core/services/permission.service';
import { createSignalCommandSchema } from './signal.schema';

export const createSignal = async (data: unknown) => {
  try {
    const parsed = validate(createSignalCommandSchema, data);
    logger.debug('signal.create.start', { data: parsed });
    ensurePermission('signal/CREATE', { allowRoles: ['ADMIN'] });
    const result = await prisma.signal.create({
      data: parsed,
    });
    logger.info('signal.create.success', { signalId: result.id });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Signal');
  }
};

export const getCurrentSignal = async () => {
  try {
    ensurePermission('signal/READ', { allowRoles: ['ADMIN', 'USER'] });
    logger.debug('signal.get.current.start');
    const result = await prisma.signal.findFirst({
      orderBy: {
        createdAt: 'desc',
      },
    });
    if (!result) throw new HttpError(404, 'Signal not found');
    logger.info('signal.get.current.success', { signalId: result.id });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Signal');
  }
};
