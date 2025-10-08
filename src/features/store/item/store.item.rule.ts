import { Prisma, StoreItem, StoreItemStatus } from '@prisma/client';
import { BusinessRule, rulesService } from '../../../core/services/rules.service';
import { ErrorCode, HttpError } from '../../../core/types/error';
import prisma from '../../../core/config/db';
import { UserItemView } from '../../item/item.types';

export type StoreItemCreateCtx = {
  userItem: UserItemView;
  cmd: { quantity: number };
};

export type StoreItemCancelCtx = {
  storeItem: Pick<StoreItem, 'id' | 'status'>;
};

export type StoreItemBidCtx = {
  storeItem: Pick<StoreItem, 'id' | 'status' | 'sellerId' | 'price'>;
  bidderId: string;
  bid: Prisma.Decimal;
};

export const storeItemCreateOnlyEnoughQuantityRule: BusinessRule<StoreItemCreateCtx> = async ({
  userItem,
  cmd,
}) => {
  if (userItem.availableQuantity < cmd.quantity) {
    return [
      false,
      new HttpError(
        409,
        'not enough quantity',
        { quantity: userItem.availableQuantity, required: cmd.quantity },
        ErrorCode.CONFLICT,
      ),
    ];
  }
  return [true];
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

rulesService.register<StoreItemCreateCtx>('storeItem.create', [
  storeItemCreateOnlyEnoughQuantityRule,
]);
rulesService.register<StoreItemCancelCtx>('storeItem.cancel', [storeItemCancelOnlyActiveRule]);
