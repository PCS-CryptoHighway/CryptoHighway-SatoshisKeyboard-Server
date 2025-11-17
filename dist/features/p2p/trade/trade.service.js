"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createP2PTrade = exports.listP2PTrades = void 0;
const db_1 = __importDefault(require("../../../core/config/db"));
const logger_1 = __importDefault(require("../../../core/config/logger"));
const error_1 = require("../../../core/types/error");
const validate_1 = require("../../../utils/validate");
const offer_service_1 = require("../offer/offer.service");
const trade_schema_1 = require("./trade.schema");
const client_1 = require("@prisma/client");
const wallet_service_1 = require("../../wallet/wallet.service");
// import { getHotUsdtAta, buildEscrowMemo, USDT_DECIMALS, USDT_MINT } from '../onchain-helpers';
const problems_1 = require("../../../utils/problems");
const cursor_helper_1 = require("../../../utils/cursor-helper");
const order_by_1 = require("../../../utils/order-by");
const filter_parser_1 = require("../../../utils/filter-parser");
const trade_config_1 = require("./trade.config");
const permission_service_1 = require("../../../core/services/permission.service");
const context_1 = require("../../../core/config/context");
const listP2PTrades = async (req) => {
    try {
        const { query, cursor, limit, sort } = req.query;
        logger_1.default.debug('listP2PTrades.start', { query, cursor, limit, sort });
        const isAdmin = (0, permission_service_1.hasRole)('ADMIN');
        const where = {
            ...(0, filter_parser_1.buildWhere)({ query }),
            ...(isAdmin ? {} : { buyerId: (0, context_1.getSecureContext)()?.userId, status: 'SETTLED' }),
        };
        const orderByRaw = (0, order_by_1.buildOrderBy)(sort, trade_config_1.P2PTRADE_SORT_CFG, trade_config_1.P2PTRADE_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const trades = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: db_1.default.p2PTrade.findMany,
            sortCfg: trade_config_1.P2PTRADE_SORT_CFG,
            cursorDefaults: trade_config_1.P2PTRADE_CURSOR_DEFAULTS,
            where,
            orderByRaw,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
        });
        logger_1.default.info('listP2PTrades.success', { count: trades.data.length });
        return trades;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'P2PTrade');
    }
};
exports.listP2PTrades = listP2PTrades;
const createP2PTrade = async (command) => {
    try {
        const cmd = (0, validate_1.validate)(trade_schema_1.createP2PTradeCommandSchema, command);
        logger_1.default.debug('createP2PTrade.start', { data: cmd });
        const result = await db_1.default.$transaction(async (tx) => {
            const offer = await (0, offer_service_1.getP2POffer)(cmd.offerId);
            if (!offer || offer.status !== 'OPEN') {
                throw new error_1.HttpError(404, 'OFFER_NOT_FOUND');
            }
            if (offer.ownerId === cmd.buyerId) {
                throw new error_1.HttpError(400, 'YOU_CANNOT_TRADE_YOUR_OWN_OFFER');
            }
            if (offer.flow === 'OFFCHAIN') {
                return offchainTrade(tx, cmd, offer);
            }
            else {
                return onchainTrade(tx, cmd, offer);
            }
        });
        logger_1.default.info('createP2PTrade.success', { tradeId: result?.id });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'P2PTrade');
    }
};
exports.createP2PTrade = createP2PTrade;
const offchainTrade = async (tx, cmd, offer) => {
    try {
        await (0, wallet_service_1.transferOneToOneFunds)(tx, {
            fromUserId: cmd.buyerId,
            toUserId: offer.ownerId,
            currency: offer.quoteAsset,
            amount: offer.unitPrice.mul(cmd.qty),
        });
        await (0, wallet_service_1.transferOneToOneFunds)(tx, {
            fromUserId: offer.ownerId,
            toUserId: cmd.buyerId,
            currency: offer.baseAsset,
            amount: new client_1.Prisma.Decimal(cmd.qty),
            source: 'RESERVED',
        });
        await (0, offer_service_1.fillP2POffer)(tx, offer.id, cmd.qty);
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
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'P2PTrade');
    }
};
// FIXME: Buraya daha sonra tekrar geleceğim şu anki çalışma durumunu düzeltmem lazım.
/**
 * @deprecated Bu özellik geçici olarak devre dışı bırakılmıştır. Lütfen kullanmayınız.
 */
const onchainTrade = async (tx, cmd, offer) => {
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
        throw new error_1.HttpError(503, 'SERVICE_UNAVAILABLE');
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'P2PTrade');
    }
};
//# sourceMappingURL=trade.service.js.map