import prisma, { TxOnly } from '../../../core/config/db';
import logger from '../../../core/config/logger';
import { HttpError } from '../../../core/types/error';
import { validate } from '../../../utils/validate';
import { fillP2POffer, getP2POffer } from '../offer/offer.service';
import { CreateP2PTradeCommand, createP2PTradeCommandSchema } from './trade.schema';
import { P2POffer, Prisma } from '@prisma/client';
import { depositFunds, transferOneToOneFunds, withDrawFunds } from '../../wallet/wallet.service';
import { prismaProblems } from '../../../utils/problems';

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
    await transferOneToOneFunds(tx, {
      fromUserId: cmd.buyerId,
      toUserId: offer.ownerId,
      currency: offer.quoteAsset,
      amount: offer.unitPrice.mul(cmd.qty),
    });
    await transferOneToOneFunds(tx, {
      fromUserId: offer.ownerId,
      toUserId: cmd.buyerId,
      currency: offer.baseAsset,
      amount: new Prisma.Decimal(cmd.qty),
      source: 'RESERVED',
    });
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

const onchainTrade = async (tx: TxOnly, cmd: CreateP2PTradeCommand, offer: P2POffer) => {};
