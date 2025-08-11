import { HttpError } from '../../../core/types/error';
import prisma from '../../../core/config/db';
import { BusinessRule, rulesService } from '../../../core/services/rules.service';

export interface RotationContext {
  id?: string;
  startsAt: Date;
  endsAt: Date;
  type: 'DAILY' | 'WEEKLY';
}

const noOverlapRule: BusinessRule<RotationContext> = async ({ startsAt, endsAt, type }) => {
  const exists = await prisma.caravanRotation.findFirst({
    where: {
      type,
      startsAt: { lte: endsAt },
      endsAt: { gte: startsAt },
    },
  });
  if (exists) {
    return [false, new HttpError(409, `${type} rotation already exists in this time range`)];
  }
  return [true];
};

const noOverlapOnUpdateRule: BusinessRule<RotationContext> = async ({
  id,
  startsAt,
  endsAt,
  type,
}) => {
  if (!id) return [true];
  const exists = await prisma.caravanRotation.findFirst({
    where: {
      type,
      startsAt: { lte: endsAt },
      endsAt: { gte: startsAt },
      id: { not: id },
    },
  });
  if (exists) {
    return [false, new HttpError(409, `${type} rotation overlaps another rotation`)];
  }
  return [true];
};

rulesService.register<RotationContext>('caravan.rotation.create', [noOverlapRule]);
rulesService.register<RotationContext>('caravan.rotation.update', [noOverlapOnUpdateRule]);
