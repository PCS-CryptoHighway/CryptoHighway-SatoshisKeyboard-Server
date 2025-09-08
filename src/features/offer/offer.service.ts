import { ExchangeOffer, FundingStatus, Prisma, TradeStatus } from '@prisma/client';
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
import { creditIngameBalance, debitIngameBalance, isCoin, isIngame } from './offer.utils';
import { ensurePermission } from '../../core/services/permission.service';

/** Teklif oluşturma use-case'i. İş kuralları ve fonlama mantığı içerir. */
export const createOffer = async (data: CreateOfferCommand) => {
  try {
    ensurePermission('offer/CREATE', { allowRoles: ['USER'] });
    logger.debug('offer.create.validate', { data });
    const parsed = validate(createOfferCommandSchema, data);
    const entity: OfferEntity = toEntity(parsed);

    const [ok, err] = await rulesService.runRules<OfferEntity>('offer.create', entity);
    if (!ok) throw err;

    const created = await prisma.$transaction(async tx => {
      let fundingStatus: FundingStatus = 'FUNDED';
      let escrowRef: string | null = null;

      if (isIngame(entity.fromCurrency)) {
        logger.debug('offer.create.reserve_ingame.start', { makerId: entity.makerId });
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
    logger.error('offer.create.failed', { error });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Offer');
  }
};

/** Teklifi CANCELLED durumuna çeker, gerekli iade işlemlerini yapar. */
export const deleteOffer = async (command: ChangeOfferStatusCommand) => {
  try {
    ensurePermission('offer/DELETE', { allowRoles: ['USER'] });
    logger.debug('offer.delete.start', { id: command.id });
    const result = await prisma.$transaction(async tx => {
      const offer = await tx.exchangeOffer.findUnique({ where: { id: command.id } });
      if (!offer) throw new HttpError(404, 'Offer not found');

      const [ok, error] = await rulesService.runRules<OfferEntity>('offer.delete', offer);
      if (!ok) throw error;
      if (offer.status !== 'OPEN') throw new HttpError(409, 'Only OPEN offers can be cancelled');

      const activeTrades = await tx.exchangeTrade.count({
        where: {
          offerId: offer.id,
          status: { in: [TradeStatus.PENDING] },
        },
      });
      if (activeTrades > 0) throw new HttpError(409, 'Offer has active trade(s); cannot cancel');

      if (isIngame(offer.fromCurrency)) {
        await creditIngameBalance(
          tx,
          offer.makerId,
          offer.fromCurrency as 'USD' | 'PCS',
          offer.fromAmount,
        );
        logger.info('offer.cancel.refund_ingame');
      } else if (isCoin(offer.fromCurrency)) {
        logger.info('offer.cancel.coin_mock_refund', {
          offerId: offer.id,
          currency: offer.fromCurrency,
          amount: offer.fromAmount.toString(),
          escrowRef: offer.escrowRef ?? null,
        });
      } else {
        throw new HttpError(422, `Unsupported fromCurrency: ${offer.fromCurrency}`);
      }

      const updated = await tx.exchangeOffer.update({
        where: { id: offer.id },
        data: { ...command },
      });

      logger.info('offer.cancel.success', { offerId: updated.id, status: updated.status });
      return updated;
    });

    return result;
  } catch (error) {
    logger.error('offer.delete.failed', { error, id: command.id });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Offer');
  }
};

/** Tekil teklif sorgusu. */
export const getOffer = async (id: string) => {
  try {
    ensurePermission('offer/READ', { allowRoles: ['USER', 'ADMIN'] });
    logger.debug('offer.get.start', { id });
    const result = await prisma.exchangeOffer.findUnique({
      where: { id },
    });
    if (!result) throw new HttpError(404, `Offer with id: ${id} is not found`);
    return result;
  } catch (error) {
    logger.error('offer.get.failed', { error, id });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Offer');
  }
};

/** Teklif listeleme. */
export const listOffer = async (req: ListItemRequest) => {
  const { search, query, page, size, sort } = req.query;
  try {
    ensurePermission('offer/QUERY', { allowRoles: ['USER', 'ADMIN'] });
    logger.debug('offer.list.start', { search, query, page, size, sort });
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
    logger.error('offer.list.failed', { error });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Offer');
  }
};

/** Teklifi kabul eder ve ticareti tamamlar. */
export const acceptOffer = async (offerId: string, takerId: string) => {
  try {
    ensurePermission('offer/ACCEPT', { allowRoles: ['USER'] });
    logger.debug('offer.accept.start', { offerId, takerId });
    const result = await prisma.$transaction(async tx => {
      const offer = await tx.exchangeOffer.findUnique({ where: { id: offerId } });
      if (!offer) throw new HttpError(404, 'Offer not found');
      if (offer.status !== 'OPEN') throw new HttpError(409, 'Offer is not OPEN');
      if (offer.makerId === takerId) throw new HttpError(409, 'Maker cannot accept own offer');

      const fromIsIngame = isIngame(offer.fromCurrency);
      const toIsIngame = isIngame(offer.toCurrency);
      if (!fromIsIngame || !toIsIngame) {
        throw new HttpError(422, 'Coin settlement not supported yet');
      }

      await debitIngameBalance(tx, takerId, offer.toCurrency as 'USD' | 'PCS', offer.toAmount);

      await creditIngameBalance(
        tx,
        offer.makerId,
        offer.toCurrency as 'USD' | 'PCS',
        offer.toAmount,
      );

      await creditIngameBalance(tx, takerId, offer.fromCurrency as 'USD' | 'PCS', offer.fromAmount);

      const updatedOfferRes = await tx.exchangeOffer.updateMany({
        where: { id: offer.id, status: 'OPEN' },
        data: { status: 'FILLED' },
      });

      if (updatedOfferRes.count !== 1) {
        throw new HttpError(409, 'Offer was modified concurrently');
      }

      const trade = await tx.exchangeTrade.create({
        data: {
          offerId: offer.id,
          fromUserId: offer.makerId,
          toUserId: takerId,
          fromCurrency: offer.fromCurrency,
          fromAmount: offer.fromAmount,
          toCurrency: offer.toCurrency,
          toAmount: offer.toAmount,
          status: 'COMPLETED',
          completedAt: new Date(),
        },
      });

      logger.info('offer.accept.success', {
        offerId: offer.id,
        tradeId: trade.id,
        makerId: offer.makerId,
        takerId,
        fromCurrency: offer.fromCurrency,
        toCurrency: offer.toCurrency,
      });

      return trade;
    });

    return result;
  } catch (error) {
    logger.error('offer.accept.failed', { error, offerId, takerId });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Offer');
  }
};
