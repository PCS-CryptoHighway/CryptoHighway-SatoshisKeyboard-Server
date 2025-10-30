import { ErrorCode, HttpError } from '../../../core/types/error';
import prisma from '../../../core/config/db';
import { BusinessRule, rulesService } from '../../../core/services/rules.service';
import { CaravanItem, CaravanItemStatus } from '@prisma/client';

const noOverlapCreate: BusinessRule<Omit<CaravanItem, 'id'>> = async ({
  itemId,
  storeProductId,
  startsAt,
  endsAt,
}) => {
  const hit = await prisma.caravanItem.findFirst({
    where: {
      itemId,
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

const noOverlapUpdate: BusinessRule<CaravanItem> = async ({
  id,
  itemId,
  storeProductId,
  startsAt,
  endsAt,
}) => {
  if (!id) return [true];

  const hit = await prisma.caravanItem.findFirst({
    where: {
      id: { not: id },
      itemId,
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

// Rule kayıtları
rulesService.register<CaravanItem>('caravan.item.create', [noOverlapCreate]);
rulesService.register<CaravanItem>('caravan.item.update', [noOverlapUpdate]);
