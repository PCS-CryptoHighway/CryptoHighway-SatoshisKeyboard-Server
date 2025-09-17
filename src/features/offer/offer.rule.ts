// src/features/offer/offer.rules.ts
import { z } from 'zod';
import { Decimal } from '@prisma/client/runtime/library';
import prisma from '../../core/config/db';
import { BusinessRule, rulesService } from '../../core/services/rules.service';
import { ErrorCode, HttpError } from '../../core/types/error';
import { OfferEntity } from './offer.types';
import { exchangeOfferConfigSchema } from '../configuration/configuration.schema';
import { validate } from '../../utils/validate';
import { getConfigurationByKey } from '../configuration/configuration.service';
import { OfferStatus } from '@prisma/client';
import { getSecureContext } from '../../core/config/context';

type OfferConfig = z.infer<typeof exchangeOfferConfigSchema>;

const loadOfferConfig = async (): Promise<OfferConfig> => {
  const { data } = await getConfigurationByKey('exchange.offer');
  return validate(exchangeOfferConfigSchema, data);
};

export const limitOpenOffersPerUser: BusinessRule<OfferEntity> = async ({ makerId }) => {
  const cfg = await loadOfferConfig();
  const openCount = await prisma.exchangeOffer.count({
    where: { makerId, status: OfferStatus.OPEN },
  });
  if (openCount >= cfg.maxOpenPerUser) {
    return [
      false,
      new HttpError(
        409,
        `Maximum number of open offers reached (${cfg.maxOpenPerUser}).`,
        undefined,
        ErrorCode.LIMIT_REACHED,
      ),
    ];
  }
  return [true];
};

const withinAmountBounds = (
  amount: Decimal,
  bounds?: { min?: number | 'infinite'; max?: number | 'infinite' },
) => {
  if (!bounds) return true;
  if (typeof bounds.min === 'number' && amount.lt(new Decimal(bounds.min))) return false;
  if (typeof bounds.max === 'number' && amount.gt(new Decimal(bounds.max))) return false;
  return true;
};

export const amountBoundsRule: BusinessRule<OfferEntity> = async ({
  fromCurrency,
  toCurrency,
  fromAmount,
  toAmount,
}) => {
  if (fromAmount.lte(0) || toAmount.lte(0)) {
    return [
      false,
      new HttpError(400, 'Amounts must be positive', undefined, ErrorCode.VALIDATION_ERROR),
    ];
  }

  const cfg = await loadOfferConfig();
  const fromBounds = cfg.bounds?.[fromCurrency];
  const toBounds = cfg.bounds?.[toCurrency];

  if (!withinAmountBounds(fromAmount, fromBounds)) {
    const minTxt = typeof fromBounds?.min === 'number' ? `${fromBounds!.min}` : undefined;
    const maxTxt = typeof fromBounds?.max === 'number' ? `${fromBounds!.max}` : 'infinite';
    return [
      false,
      new HttpError(
        400,
        `From amount out of bounds for ${fromCurrency} (allowed: min ${minTxt ?? 0}${
          maxTxt ? `, max ${maxTxt}` : ''
        }).`,
        undefined,
        ErrorCode.VALIDATION_ERROR,
      ),
    ];
  }

  if (!withinAmountBounds(toAmount, toBounds)) {
    const minTxt = typeof toBounds?.min === 'number' ? `${toBounds!.min}` : undefined;
    const maxTxt = typeof toBounds?.max === 'number' ? `${toBounds!.max}` : 'infinite';
    return [
      false,
      new HttpError(
        400,
        `To amount out of bounds for ${toCurrency} (allowed: min ${minTxt ?? 0}${
          maxTxt ? `, max ${maxTxt}` : ''
        }).`,
        undefined,
        ErrorCode.VALIDATION_ERROR,
      ),
    ];
  }

  return [true];
};

export const canCancelOnlyOpenRule: BusinessRule<OfferEntity> = async ({ status }) => {
  if (status !== OfferStatus.OPEN)
    return [false, new HttpError(400, 'Only OPEN offers can be canceled')];
  return [true];
};

export const onlyOwnerCanCancelRule: BusinessRule<OfferEntity & { actorId?: string }> = async ({
  makerId,
}) => {
  const actorId = getSecureContext()?.userId;
  if (!actorId || makerId !== actorId)
    return [false, new HttpError(403, 'Forbidden', undefined, ErrorCode.INVALID_CREDENTIALS)];
  return [true];
};

rulesService.register<OfferEntity>('offer.create', [limitOpenOffersPerUser, amountBoundsRule]);
rulesService.register<OfferEntity>('offer.delete', [onlyOwnerCanCancelRule, canCancelOnlyOpenRule]);
