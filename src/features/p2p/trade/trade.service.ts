import prisma, { TxOnly } from '../../../core/config/db';
import logger from '../../../core/config/logger';
import { HttpError } from '../../../core/types/error';
import { validate } from '../../../utils/validate';
import { fillP2POffer, getP2POffer, tryReserveOfferQty } from '../offer/offer.service';
import { CreateP2PTradeCommand, createP2PTradeCommandSchema } from './trade.schema';
import { P2POffer, Prisma } from '@prisma/client';
import {
  depositFunds,
  getWalletByUserId,
  transferOneToOneFunds,
  withDrawFunds,
} from '../../wallet/wallet.service';
// import { getHotUsdtAta, buildEscrowMemo, USDT_DECIMALS, USDT_MINT } from '../onchain-helpers';
import { prismaProblems } from '../../../utils/problems';
import { ListItemRequest } from '../../../core/types/schema';
import { listWithCursorKeyset } from '../../../utils/cursor-helper';
import { buildOrderBy } from '../../../utils/order-by';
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

// FIXME: Buraya daha sonra tekrar geleceğim şu anki çalışma durumunu düzeltmem lazım.
/**
 * @deprecated Bu özellik geçici olarak devre dışı bırakılmıştır. Lütfen kullanmayınız.
 */
const onchainTrade = async (tx: TxOnly, cmd: CreateP2PTradeCommand, offer: P2POffer) => {
  try {
    // if (offer.flow !== 'ONCHAIN_IN' || offer.quoteAsset !== 'USDT') {
    //   throw new HttpError(400, 'OFFER_NOT_ONCHAIN_USDT');
    // }
    // const qty = new Prisma.Decimal(cmd.qty);
    // if (qty.lte(0)) throw new HttpError(400, 'INVALID_QTY');
    // if (offer.remainingQty.lt(qty)) throw new HttpError(400, 'INSUFFICIENT_REMAINING_QTY');
    // const reserved = await tryReserveOfferQty(tx, offer.id, qty);
    // if (!reserved) throw new HttpError(400, 'INSUFFICIENT_REMAINING_QTY');
    // const grossQuoteAmount = offer.unitPrice.mul(qty);
    // const raw = BigInt(Math.round(Number(grossQuoteAmount) * 10 ** USDT_DECIMALS));
    // const buyerWallet = await getWalletByUserId(cmd.buyerId);
    // if (!buyerWallet?.solanaPublicKey || buyerWallet.solanaLinkStatus !== 'VERIFIED') {
    //   throw new HttpError(400, 'BUYER_WALLET_NOT_LINKED');
    // }
    // const buyerPubkey = buyerWallet.solanaPublicKey;
    // const hotAtaPk = await getHotUsdtAta();
    // const trade = await tx.p2PTrade.create({
    //   data: {
    //     offerId: offer.id,
    //     buyerId: cmd.buyerId,
    //     flow: offer.flow,
    //     baseAsset: offer.baseAsset,
    //     quoteAsset: offer.quoteAsset,
    //     unitPrice: offer.unitPrice,
    //     qty: qty,
    //     grossQuoteAmount,
    //     status: 'PENDING',
    //     escrowFromAddress: buyerPubkey,
    //   },
    //   select: { id: true },
    // });

    // const memo = buildEscrowMemo(trade.id);

    // await tx.p2PTrade.update({
    //   where: { id: trade.id },
    //   data: {
    //     escrowExpectedMemo: memo,
    //   },
    // });

    // return {
    //   id: trade.id,
    //   status: 'PENDING' as const,
    //   payment: {
    //     network: 'solana',
    //     mint: USDT_MINT.toBase58(),
    //     decimals: USDT_DECIMALS,
    //     destinationAta: hotAtaPk.toBase58(),
    //     amountUi: grossQuoteAmount.toString(),
    //     amountRaw: raw.toString(),
    //     memo,
    //     expiresAt: new Date(Date.now() + 1000 * 60 * 10).toISOString(),
    //   },
    // };
    throw new HttpError(503, 'SERVICE_UNAVAILABLE');
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'P2PTrade');
  }
};
