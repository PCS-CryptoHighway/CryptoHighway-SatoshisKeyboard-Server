import { StoreItem, StoreItemStatus, UserItem, UserItemStatus } from '@prisma/client';
import { BusinessRule, rulesService } from '../../../core/services/rules.service';
import { ErrorCode, HttpError } from '../../../core/types/error';

export type StoreItemCreateCtx = {
  sellerId: string;
  userItemId: string;
  userItem: Pick<UserItem, 'userId' | 'itemId' | 'status'>; // preloaded
};

/** Kural: Item zaten satışta olmamalı */
export const userItemNotOnSaleRule: BusinessRule<StoreItemCreateCtx> = async ({
  userItem,
  userItemId,
}) => {
  if (userItem.status === UserItemStatus.ON_SALE) {
    return [
      false,
      new HttpError(409, `item ${userItemId} is already ON_SALE`, undefined, ErrorCode.CONFLICT),
    ];
  }
  return [true];
};
export type StoreItemCancelCtx = {
  storeItem: Pick<StoreItem, 'id' | 'status'>;
};

export const storeItemCancelOnlyActiveRule: BusinessRule<StoreItemCancelCtx> = async ({
  storeItem,
}) => {
  if (storeItem.status !== StoreItemStatus.ACTIVE) {
    return [
      false,
      new HttpError(409, `store item ${storeItem.id} is not ACTIVE`, undefined, ErrorCode.CONFLICT),
    ];
  }
  return [true];
};

rulesService.register<StoreItemCancelCtx>('storeItem.cancel', [storeItemCancelOnlyActiveRule]);

rulesService.register<StoreItemCreateCtx>('storeItem.create', [userItemNotOnSaleRule]);
