import prisma from '../../../core/config/db';
import { validate } from '../../../utils/validate';
import { createCaravanItemCommandSchema } from './caravan.rotation.schema';
import { HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import logger from '../../../core/config/logger';
import { rulesService } from '../../../core/services/rules.service';
import { CaravanItem } from '@prisma/client';
import { ensurePermission } from '../../../core/services/permission.service';

export const createCaravanItem = async (data: unknown) => {
  try {
    ensurePermission('caravanItem/CREATE', { allowRoles: ['ADMIN'] });
    const parsed = validate(createCaravanItemCommandSchema, data);
    const { itemId, storeProductId, status, startsAt, endsAt } = parsed;
    logger.debug('caravan.item.create.start', { itemId, storeProductId, status, startsAt, endsAt });
    const [ok, err] = await rulesService.runRules<
      Omit<CaravanItem, 'id' | 'createdAt' | 'updatedAt'>
    >('caravan.item.create', { itemId, storeProductId, status, startsAt, endsAt });
    if (!ok) throw err;
    const result = await prisma.caravanItem.create({ data: parsed });
    logger.info('caravan.item.create.success', {
      id: result.id,
      itemId,
      storeProductId,
      status,
      startsAt,
      endsAt,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'CaravanItem');
  }
};
