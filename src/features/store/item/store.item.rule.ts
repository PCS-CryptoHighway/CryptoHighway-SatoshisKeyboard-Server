import { Prisma, StoreItem, StoreItemStatus, UserItem, UserItemStatus } from '@prisma/client';
import { BusinessRule, rulesService } from '../../../core/services/rules.service';
import { ErrorCode, HttpError } from '../../../core/types/error';
import prisma from '../../../core/config/db';

export type StoreItemCreateCtx = {
  sellerId: string;
  userItemId: string;
  userItem: Pick<UserItem, 'userId' | 'itemId' | 'status'>; // preloaded
};

export type StoreItemBidCtx = {
  storeItem: Pick<StoreItem, 'id' | 'status' | 'sellerId' | 'price'>;
  bidderId: string;
  bid: Prisma.Decimal;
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

export const storeItemBidOnlyActiveRule: BusinessRule<StoreItemBidCtx> = async ({ storeItem }) => {
  if (storeItem.status !== StoreItemStatus.ACTIVE) {
    return [
      false,
      new HttpError(409, `store item ${storeItem.id} is not ACTIVE`, undefined, ErrorCode.CONFLICT),
    ];
  }
  return [true];
};

export const storeItemBidOnlyNotSellerRule: BusinessRule<StoreItemBidCtx> = async ({
  storeItem,
  bidderId,
}) => {
  if (storeItem.sellerId === bidderId) {
    return [
      false,
      new HttpError(409, `seller cannot bid on own item`, undefined, ErrorCode.CONFLICT),
    ];
  }
  return [true];
};

export const storeItemBidOnlyLowerThanPriceRule: BusinessRule<StoreItemBidCtx> = async ({
  storeItem,
  bid,
}) => {
  if (storeItem.price.lessThan(new Prisma.Decimal(bid))) {
    return [
      false,
      new HttpError(409, `bid must be lower than price`, undefined, ErrorCode.CONFLICT),
    ];
  }
  return [true];
};

export const storeItemBidOnlyOneBidPerUserRule: BusinessRule<StoreItemBidCtx> = async ({
  storeItem,
  bidderId,
}) => {
  const existing = await prisma.storeItemBid.findFirst({
    where: { storeItemId: storeItem.id, bidderId },
  });
  if (!existing) {
    return [true];
  }
  return [
    false,
    new HttpError(
      409,
      `user ${bidderId} has already bid on store item ${storeItem.id}`,
      undefined,
      ErrorCode.CONFLICT,
    ),
  ];
};

rulesService.register<StoreItemBidCtx>('storeItem.bid', [
  storeItemBidOnlyActiveRule,
  storeItemBidOnlyNotSellerRule,
  storeItemBidOnlyLowerThanPriceRule,
]);

rulesService.register<StoreItemCancelCtx>('storeItem.cancel', [storeItemCancelOnlyActiveRule]);

rulesService.register<StoreItemCreateCtx>('storeItem.create', [userItemNotOnSaleRule]);
