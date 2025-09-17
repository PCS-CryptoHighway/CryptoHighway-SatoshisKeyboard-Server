import { Prisma } from '@prisma/client';
import prisma from '../../../core/config/db';
import logger from '../../../core/config/logger';
import { ensurePermission } from '../../../core/services/permission.service';
import { rulesService } from '../../../core/services/rules.service';
import { HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import { changeUserItemStatus, getUserItemById } from '../../item/item.service';
import { StoreItemCreateCtx } from './store.item.rule';
import { createStoreItemCommandSchema } from './store.item.schema';
import { CreateStoreItemCommand, StoreItemView } from './store.item.types';

export const createStoreItem = async (command: CreateStoreItemCommand): Promise<StoreItemView> => {
  try {
    ensurePermission('storeItem/OWN_CREATE', { allowRoles: ['USER'], ownerId: command.sellerId });
    const data = createStoreItemCommandSchema.parse(command);
    logger.debug('storeItem.create.start', data);
    const result = await prisma.$transaction(async tx => {
      const userItem = await getUserItemById(tx, data.sellerId, data.itemId);
      const [ok, ruleErr] = await rulesService.runRules<StoreItemCreateCtx>('storeItem.create', {
        sellerId: data.sellerId,
        itemId: data.itemId,
        userItem,
      });
      if (!ok) throw ruleErr;
      await changeUserItemStatus(tx, {
        userId: data.sellerId,
        itemId: data.itemId,
        status: 'ON_SALE',
      });

      // 2.b) StoreItem kaydını ekle
      const created = await tx.storeItem.create({
        data: {
          itemId: data.itemId,
          sellerId: data.sellerId,
          currency: data.currency,
          price: new Prisma.Decimal(data.price),
        },
      });

      const result: StoreItemView = {
        id: created.id,
        itemId: created.itemId,
        sellerId: created.sellerId,
        name: userItem.name,
        description: userItem.description,
        imageUrl: userItem.imageUrl,
        game: userItem.game,
        category: userItem.category,
      };

      return result;
    });

    logger.info('storeItem.create.success', {
      storeItemId: result.id,
      itemId: result.itemId,
      sellerId: result.sellerId,
    });

    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreItem');
  }
};
