import { ExchangeOffer, FundingStatus, Prisma } from '@prisma/client';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { rulesService } from '../../core/services/rules.service';
import { HttpError } from '../../core/types/error';
import { ListItemRequest } from '../../core/types/schema';
import { buildOrderBy, buildWhere } from '../../utils/filterParser';
import { prismaProblems } from '../../utils/problems';
import { validate } from '../../utils/validate';
import { toEntity } from './offer.mapper';
import { createOfferCommandSchema } from './offer.schema';
import { ChangeOfferStatusCommand, CreateOfferCommand, OfferEntity } from './offer.types';
import { ListResult, PageResult } from '../../core/rest/result';
import { debitIngameBalance, isCoin, isIngame } from './offer.utils';

export const createOffer = async (data: CreateOfferCommand) => {
  try {
    const parsed = validate(createOfferCommandSchema, data);
    const entity: OfferEntity = toEntity(parsed);

    const [ok, err] = await rulesService.runRules<OfferEntity>('offer.create', entity);
    if (!ok) throw err;

    const created = await prisma.$transaction(async tx => {
      let fundingStatus: FundingStatus = 'FUNDED';
      let escrowRef: string | null = null;

      if (isIngame(entity.fromCurrency)) {
        await debitIngameBalance(
          tx,
          entity.makerId,
          entity.fromCurrency as 'USD' | 'PCS',
          entity.fromAmount,
        );

        logger.info('offer.create.reserve_ingame', {
          makerId: entity.makerId,
          currency: entity.fromCurrency,
          amount: entity.fromAmount.toString?.() ?? String(entity.fromAmount),
        });
      } else if (isCoin(entity.fromCurrency)) {
        fundingStatus = 'PENDING_FUNDS';
        escrowRef = crypto.randomUUID();

        const w = await tx.wallet.findUnique({ where: { userId: entity.makerId } });
        if (!w?.solanaWalletAddress) {
          throw new HttpError(422, 'Maker wallet missing solanaWalletAddress for coin funding');
        }

        logger.info('offer.create.pending_funds', {
          makerId: entity.makerId,
          currency: entity.fromCurrency,
          amount: entity.fromAmount.toString?.() ?? String(entity.fromAmount),
          escrowRef,
        });
      } else {
        throw new HttpError(422, `Unsupported fromCurrency: ${entity.fromCurrency}`);
      }

      const result = await tx.exchangeOffer.create({
        data: {
          ...entity,
          fundingStatus,
          escrowRef,
        },
      });

      logger.info('offer.create.success', {
        offerId: result.id,
        makerId: result.makerId,
        fromCurrency: result.fromCurrency,
        toCurrency: result.toCurrency,
        fundingStatus: result.fundingStatus,
      });

      return result;
    });

    return created;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Offer'); // "Rotation" yerine doğru context
  }
};

export const deleteOffer = async (command: ChangeOfferStatusCommand) => {
  try {
    const entity = await getOffer(command.id);
    const [ok, error] = await rulesService.runRules<OfferEntity>('offer.delete', entity);
    if (!ok) throw error;
    const result = await prisma.exchangeOffer.update({
      where: { id: command.id },
      data: {
        ...command,
      },
    });
    logger.info('Offer canceled -> ', result);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Offer');
  }
};

export const getOffer = async (id: string) => {
  try {
    const result = await prisma.exchangeOffer.findUnique({
      where: { id },
    });
    if (!result) throw new HttpError(404, `Offer with id: ${id} is not found`);
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Offer');
  }
};

export const listOffer = async (req: ListItemRequest) => {
  const { search, query, page, size, sort } = req.query;
  try {
    const where = buildWhere({
      search,
      query,
      searchFields: ['fromCurrency', 'toCurrency'],
    });
    const orderBy = buildOrderBy(sort);
    const isPaged = page !== undefined && size !== undefined;

    const [items, totalItems] = await Promise.all([
      prisma.exchangeOffer.findMany({
        where,
        orderBy,
        ...(isPaged ? { skip: (page! - 1) * size!, take: size! } : {}),
      }),
      prisma.exchangeOffer.count({ where }),
    ]);
    if (isPaged) {
      const safeSize = Math.max(size!, 1);
      const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));

      const pageResult: PageResult<ExchangeOffer> = {
        data: items,
        page: page!,
        size: safeSize,
        totalItems,
        totalPages,
        hasNextPage: page! < totalPages,
        hasPrevPage: page! > 1,
      };
      return pageResult;
    }

    const listResult: ListResult<ExchangeOffer> = {
      data: items,
      totalItems,
    };
    return listResult;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Offer');
  }
};
