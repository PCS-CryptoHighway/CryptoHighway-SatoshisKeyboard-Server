import { UserItem, UserItemStatus } from '@prisma/client';
import { BusinessRule, rulesService } from '../../../core/services/rules.service';
import { ErrorCode, HttpError } from '../../../core/types/error';

export type StoreItemCreateCtx = {
  sellerId: string;
  itemId: string;
  userItem: Pick<UserItem, 'userId' | 'itemId' | 'status'>; // preloaded
};

/** Kural: Item zaten satışta olmamalı */
export const userItemNotOnSaleRule: BusinessRule<StoreItemCreateCtx> = async ({
  userItem,
  itemId,
}) => {
  if (userItem.status === UserItemStatus.ON_SALE) {
    return [
      false,
      new HttpError(409, `item ${itemId} is already ON_SALE`, undefined, ErrorCode.CONFLICT),
    ];
  }
  return [true];
};

rulesService.register<StoreItemCreateCtx>('storeItem.create', [userItemNotOnSaleRule]);
