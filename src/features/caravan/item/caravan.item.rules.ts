import { ErrorCode, HttpError } from '../../../core/types/error';
import prisma from '../../../core/config/db';
import { BusinessRule, rulesService } from '../../../core/services/rules.service';
import { CaravanItem, CaravanItemStatus } from '@prisma/client';
import { toUtcMidnight } from '../../../utils/time';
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
        'Bu item + storeProduct için çakışan tarih aralığı var',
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
      status: { in: ['SCHEDULED', 'ACTIVE'] },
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
        'Güncelleme mevcut pencereyle çakışıyor',
        undefined,
        ErrorCode.ENTITY_ALREADY_EXISTS,
      ),
    ];
  }
  return [true];
};

const statusBasedDateValidation: BusinessRule<CaravanItem> = async newData => {
  const { id, status: finalStatus, startsAt: finalStartsAt, endsAt: finalEndsAt } = newData;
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
  const now = new Date();
  const todayUtc00 = toUtcMidnight(now);

  if (finalStatus === CaravanItemStatus.CANCELED) {
    return [true];
  }

  if (finalStatus === CaravanItemStatus.ENDED) {
    if (finalStartsAt.getTime() >= todayUtc00.getTime()) {
      return [
        false,
        new HttpError(
          400,
          'The start date must be in the past to change to ENDED status.',
          undefined,
          'INVALID_INPUT',
        ),
      ];
    }
    return [true];
  }

  if (finalStatus === CaravanItemStatus.SCHEDULED) {
    if (finalStartsAt.getTime() <= todayUtc00.getTime()) {
      return [
        false,
        new HttpError(
          400,
          'The start date must be in the future for SCHEDULED status.',
          undefined,
          'INVALID_INPUT',
        ),
      ];
    }
    if (finalEndsAt.getTime() - finalStartsAt.getTime() < DAY_MS) {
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
  }

  if (finalStatus === CaravanItemStatus.ACTIVE) {
    if (
      finalStartsAt.getTime() > todayUtc00.getTime() ||
      finalEndsAt.getTime() <= todayUtc00.getTime()
    ) {
      return [
        false,
        new HttpError(
          400,
          'The start date must be in the past and the end date must be in the future for ACTIVE status.',
          undefined,
          'INVALID_INPUT',
        ),
      ];
    }
    return [true];
  }

  return [true];
};

rulesService.register<CaravanItem>('caravan.item.create', [noOverlapCreate, storeProductExists]);
rulesService.register<CaravanItem>('caravan.item.update', [
  noOverlapUpdate,
  statusBasedDateValidation,
  storeProductExists,
]);
