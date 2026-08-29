import prisma, { TxOnly } from '../../../core/config/db';
import logger from '../../../core/config/logger';
import { HttpError } from '../../../core/types/error';
import { validate } from '../../../utils/validate';
import { fillP2POffer, getP2POffer } from '../offer/offer.service';
import { CreateP2PTradeCommand, createP2PTradeCommandSchema } from './trade.schema';
import { P2POffer, Prisma, MemoryCoreTransactionType } from '@prisma/client';
import { transferOneToOneFunds } from '../../memoryCore/memoryCore.service';
import { prismaProblems } from '../../../utils/problems';
import { ListItemRequest } from '../../../core/types/schema';
import { listWithCursorKeyset } from '../../../utils/cursor-helper';
import { buildOrderBy } from '../../../utils/deployment-by';
import { buildWhere } from '../../../utils/filter-parser';
import { P2PTRADE_CURSOR_DEFAULTS, P2PTRADE_SORT_CFG } from './trade.config';
import { hasRole } from '../../../core/services/permission.service';
import { getSecureContext } from '../../../core/config/context';

export const listP2PTrades = async (req: ListItemRequest) => {
  try {
    const { query, cursor, limit, sort } = req.query;
    logger.debug('listP2PTrades.start', { query, cursor, limit, sort });
    const isAdmin = hasRole('ADMIN');
    const where = {
      ...buildWhere({ query }),
      ...(isAdmin ? {} : { buyerId: getSecureContext()?.userId, status: 'SETTLED' }),
    };
    const orderByRaw = buildOrderBy(sort, P2PTRADE_SORT_CFG, P2PTRADE_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const trades = await listWithCursorKeyset({
      prismaFindMany: prisma.p2PTrade.findMany,
      sortCfg: P2PTRADE_SORT_CFG,
      cursorDefaults: P2PTRADE_CURSOR_DEFAULTS,
      where,
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
    });
    logger.info('listP2PTrades.success', { count: trades.data.length });
    return trades;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'P2PTrade');
  }
};

export const createP2PTrade = async (command: unknown) => {
  try {
    const cmd = validate(createP2PTradeCommandSchema, command);
    logger.debug('createP2PTrade.start', { data: cmd });
    const result = await prisma.$transaction(async tx => {
      const offer = await getP2POffer(cmd.offerId);
      if (!offer || offer.status !== 'OPEN') {
        throw new HttpError(404, 'OFFER_NOT_FOUND');
      }
      if (offer.ownerId === cmd.buyerId) {
        throw new HttpError(400, 'YOU_CANNOT_TRADE_YOUR_OWN_OFFER');
      }
      if (offer.flow === 'OFFCHAIN') {
        return offchainTrade(tx, cmd, offer);
      } else {
        return onchainTrade(tx, cmd, offer);
      }
    });
    logger.info('createP2PTrade.success', { tradeId: result?.id });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'P2PTrade');
  }
};

const offchainTrade = async (tx: TxOnly, cmd: CreateP2PTradeCommand, offer: P2POffer) => {
  try {
    await transferOneToOneFunds(
      tx,
      {
        fromUserId: cmd.buyerId,
        toUserId: offer.ownerId,
        amount: offer.unitPrice.mul(cmd.qty),
      },
      {
        from: {
          type: MemoryCoreTransactionType.TRANSFER_OUT,
          referenceType: 'P2P_TRADE_PAYMENT',
          referenceId: offer.id,
          description: 'P2P trade — buyer pays quote amount',
        },
        to: {
          type: MemoryCoreTransactionType.TRANSFER_IN,
          referenceType: 'P2P_TRADE_PAYMENT',
          referenceId: offer.id,
          description: 'P2P trade — seller receives quote amount',
        },
      },
    );
    await transferOneToOneFunds(
      tx,
      {
        fromUserId: offer.ownerId,
        toUserId: cmd.buyerId,
        amount: new Prisma.Decimal(cmd.qty),
        source: 'RESERVED',
      },
      {
        from: {
          type: MemoryCoreTransactionType.TRANSFER_OUT,
          referenceType: 'P2P_TRADE_DELIVERY',
          referenceId: offer.id,
          description: 'P2P trade — seller delivers from RESERVED',
        },
        to: {
          type: MemoryCoreTransactionType.TRANSFER_IN,
          referenceType: 'P2P_TRADE_DELIVERY',
          referenceId: offer.id,
          description: 'P2P trade — buyer receives base amount',
        },
      },
    );
    await fillP2POffer(tx, offer.id, cmd.qty);
    const trade = await tx.p2PTrade.create({
      data: {
        offerId: offer.id,
        buyerId: cmd.buyerId,
        flow: offer.flow,
        baseAsset: offer.baseAsset,
        quoteAsset: offer.quoteAsset,
        unitPrice: offer.unitPrice,
        grossQuoteAmount: offer.unitPrice.mul(cmd.qty),
        qty: cmd.qty,
        status: 'SETTLED',
      },
    });
    return trade;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'P2PTrade');
  }
};

/**
 * @deprecated On-chain P2P trading has been removed. Only off-chain (game network) trades are supported.
 */
const onchainTrade = async (_tx: TxOnly, cmd: CreateP2PTradeCommand, offer: P2POffer) => {
  logger.warn('onchainTrade attempted on deprecated flow', {
    offerId: offer.id,
    buyerId: cmd.buyerId,
    flow: offer.flow,
  });
  throw new HttpError(
    503,
    'On-chain P2P trading is no longer supported. Please use off-chain trades.',
    undefined,
    'ONCHAIN_TRADE_UNAVAILABLE',
  );
};
