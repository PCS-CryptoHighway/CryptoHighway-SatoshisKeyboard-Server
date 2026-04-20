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
const memoryCore_service_1 = require("../../memoryCore/memoryCore.service");
const problems_1 = require("../../../utils/problems");
const cursor_helper_1 = require("../../../utils/cursor-helper");
const deployment_by_1 = require("../../../utils/deployment-by");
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
        const orderByRaw = (0, deployment_by_1.buildOrderBy)(sort, trade_config_1.P2PTRADE_SORT_CFG, trade_config_1.P2PTRADE_CURSOR_DEFAULTS);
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
        await (0, memoryCore_service_1.transferOneToOneFunds)(tx, {
            fromUserId: cmd.buyerId,
            toUserId: offer.ownerId,
            amount: offer.unitPrice.mul(cmd.qty),
        });
        await (0, memoryCore_service_1.transferOneToOneFunds)(tx, {
            fromUserId: offer.ownerId,
            toUserId: cmd.buyerId,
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
/**
 * @deprecated On-chain P2P trading has been removed. Only off-chain (game network) trades are supported.
 */
const onchainTrade = async (_tx, cmd, offer) => {
    logger_1.default.warn('onchainTrade attempted on deprecated flow', {
        offerId: offer.id,
        buyerId: cmd.buyerId,
        flow: offer.flow,
    });
    throw new error_1.HttpError(503, 'On-chain P2P trading is no longer supported. Please use off-chain trades.', undefined, 'ONCHAIN_TRADE_UNAVAILABLE');
};
//# sourceMappingURL=trade.service.js.map