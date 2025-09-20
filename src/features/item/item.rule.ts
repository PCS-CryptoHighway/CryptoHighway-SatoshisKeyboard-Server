// src/modules/item/useritem.remove.rule.ts
import { UserItem, UserItemStatus } from '@prisma/client';
import { BusinessRule, rulesService } from '../../core/services/rules.service';
import { HttpError } from '../../core/types/error';

export type UserItemRemoveCtx = {
  userItemId: string;
  userItem: Pick<UserItem, 'id' | 'status'>; // preloaded
};

export const userItemNotOnSaleBeforeRemove: BusinessRule<UserItemRemoveCtx> = async ({
  userItem,
  userItemId,
}) => {
  if (userItem.status === UserItemStatus.ON_SALE) {
    return [false, new HttpError(409, `userItem ${userItemId} is ON_SALE`)];
  }
  return [true];
};

// register
rulesService.register<UserItemRemoveCtx>('userItem.remove', [userItemNotOnSaleBeforeRemove]);
rulesService.register<UserItemRemoveCtx>('userItem.changeOwner', [userItemNotOnSaleBeforeRemove]);
