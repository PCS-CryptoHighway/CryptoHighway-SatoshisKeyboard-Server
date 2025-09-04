import { ErrorCode, HttpError } from '../../../core/types/error';
import prisma from '../../../core/config/db';
import { BusinessRule, rulesService } from '../../../core/services/rules.service';
import { RotationEntity } from './caravan.rotation.types';

const noOverlapRule: BusinessRule<RotationEntity> = async ({ startsAt, endsAt, type }) => {
  const exists = await prisma.caravanRotation.findFirst({
    where: {
      type,
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
    },
  });
  if (exists) {
    return [
      false,
      new HttpError(
        409,
        `${type} rotation already exists in this time range`,
        undefined,
        ErrorCode.ENTITY_ALREADY_EXISTS,
      ),
    ];
  }
  return [true];
};

const noOverlapOnUpdateRule: BusinessRule<RotationEntity> = async ({
  id,
  startsAt,
  endsAt,
  type,
}) => {
  if (!id) return [true];
  const exists = await prisma.caravanRotation.findFirst({
    where: {
      type,
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
      id: { not: id },
    },
  });
  if (exists) {
    return [
      false,
      new HttpError(
        409,
        `${type} rotation overlaps another rotation`,
        undefined,
        ErrorCode.ENTITY_ALREADY_EXISTS,
      ),
    ];
  }
  return [true];
};

rulesService.register<RotationEntity>('caravan.rotation.create', [noOverlapRule]);
rulesService.register<RotationEntity>('caravan.rotation.update', [noOverlapOnUpdateRule]);
