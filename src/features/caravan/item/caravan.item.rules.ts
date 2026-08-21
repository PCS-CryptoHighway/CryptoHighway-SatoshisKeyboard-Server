import { ErrorCode, HttpError } from '../../../core/types/error';
import prisma from '../../../core/config/db';
import { BusinessRule, rulesService } from '../../../core/services/rules.service';
import { CaravanItem, CaravanItemStatus } from '@prisma/client';
import { existsStoreProduct } from '../../store-product/store-product.service';

const DAY_MS = 24 * 60 * 60 * 1000;

const noOverlapCreate: BusinessRule<Omit<CaravanItem, 'id'>> = async ({
  storeProductId,
  startsAt,
  endsAt,
}) => {
  const hit = await prisma.caravanItem.findFirst({
    where: {
      storeProductId,
      status: { in: [CaravanItemStatus.SCHEDULED, CaravanItemStatus.ACTIVE] },
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
    },
    select: { id: true },
  });

  if (hit) {
    return [
      false,
      new HttpError(
        409,
        'This item already has an overlapping window for that store product',
        undefined,
        ErrorCode.ENTITY_ALREADY_EXISTS,
      ),
    ];
  }
  return [true];
};

const storeProductExists: BusinessRule<CaravanItem> = async ({ storeProductId }) => {
  const exists = await existsStoreProduct(storeProductId);
  if (!exists) {
    return [
      false,
      new HttpError(404, 'Store product not found', undefined, ErrorCode.ENTITY_NOT_FOUND),
    ];
  }
  return [true];
};

const noOverlapUpdate: BusinessRule<CaravanItem> = async ({
  id,
  storeProductId,
  startsAt,
  endsAt,
}) => {
  if (!id) return [true];

  const hit = await prisma.caravanItem.findFirst({
    where: {
      id: { not: id },
      storeProductId,
      status: { in: [CaravanItemStatus.SCHEDULED, CaravanItemStatus.ACTIVE] },
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
    },
    select: { id: true },
  });

  if (hit) {
    return [
      false,
      new HttpError(
        409,
        'The update overlaps an existing window',
        undefined,
        ErrorCode.ENTITY_ALREADY_EXISTS,
      ),
    ];
  }
  return [true];
};

const validateDateWindow: BusinessRule<CaravanItem> = async newData => {
  const { id, startsAt, endsAt } = newData;

  if (id) {
    const exists = await prisma.caravanItem.findUnique({
      where: { id: id as string },
      select: { id: true },
    });
    if (!exists) {
      return [
        false,
        new HttpError(404, 'This item does not exist', undefined, ErrorCode.ENTITY_NOT_FOUND),
      ];
    }
  }

  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
    return [
      false,
      new HttpError(400, 'startsAt and endsAt must be valid dates', undefined, 'INVALID_INPUT'),
    ];
  }

  if (endsAt.getTime() - startsAt.getTime() < DAY_MS) {
    return [
      false,
      new HttpError(
        400,
        'The end date must be at least 1 day after the start date.',
        undefined,
        'INVALID_INPUT',
      ),
    ];
  }

  return [true];
};

rulesService.register<CaravanItem>('caravan.item.create', [
  validateDateWindow,
  noOverlapCreate,
  storeProductExists,
]);
rulesService.register<CaravanItem>('caravan.item.update', [
  validateDateWindow,
  noOverlapUpdate,
  storeProductExists,
]);
