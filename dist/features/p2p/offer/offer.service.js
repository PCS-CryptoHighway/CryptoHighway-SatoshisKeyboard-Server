"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.listP2POffers = exports.cancelP2POffer = exports.fillP2POffer = exports.getP2POffer = exports.createP2POffer = void 0;
exports.tryReserveOfferQty = tryReserveOfferQty;
const logger_1 = __importDefault(require("../../../core/config/logger"));
const validate_1 = require("../../../utils/validate");
const offer_schema_1 = require("./offer.schema");
const db_1 = __importDefault(require("../../../core/config/db"));
const wallet_service_1 = require("../../wallet/wallet.service");
const client_1 = require("@prisma/client");
const error_1 = require("../../../core/types/error");
const problems_1 = require("../../../utils/problems");
const order_by_1 = require("../../../utils/order-by");
const filter_parser_1 = require("../../../utils/filter-parser");
const cursor_helper_1 = require("../../../utils/cursor-helper");
const permission_service_1 = require("../../../core/services/permission.service");
const offer_config_1 = require("./offer.config");
const createP2POffer = async (command) => {
    try {
        const cmd = (0, validate_1.validate)(offer_schema_1.createP2POfferCommandSchema, command);
        logger_1.default.debug('createP2POffer.start', { data: cmd });
        if (cmd.baseAsset === cmd.quoteAsset) {
            throw new error_1.HttpError(400, 'BASE_AND_QUOTE_ASSETS_CANNOT_BE_THE_SAME');
        }
        const result = await db_1.default.$transaction(async (tx) => {
            await (0, wallet_service_1.reserveFunds)(tx, {
                userId: cmd.ownerId,
                currency: cmd.baseAsset,
                amount: new client_1.Prisma.Decimal(cmd.totalQty),
            });
            const offer = await tx.p2POffer.create({
                data: {
                    ...cmd,
                    remainingQty: cmd.totalQty,
                    flow: cmd.quoteAsset === 'USDT' ? 'ONCHAIN_IN' : 'OFFCHAIN',
                },
            });
            return offer;
        });
        logger_1.default.info('createP2POffer.success', { offerId: result.id });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Room');
    }
};
exports.createP2POffer = createP2POffer;
const getP2POffer = async (id) => {
    try {
        const offer = await db_1.default.p2POffer.findUnique({ where: { id } });
        return offer;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Room');
    }
};
exports.getP2POffer = getP2POffer;
async function tryReserveOfferQty(tx, offerId, qty) {
    const updated = await tx.p2POffer.updateMany({
        where: {
            id: offerId,
            status: 'OPEN',
            remainingQty: { gte: qty }, // kritik guard
        },
        data: {
            remainingQty: { decrement: qty },
            pendingQty: { increment: qty },
        },
    });
    return updated.count === 1;
}
const fillP2POffer = async (tx, id, qty) => {
    try {
        logger_1.default.debug('fillP2POffer.start', { offerId: id, qty });
        const offer = await tx.p2POffer.findUnique({ where: { id } });
        if (!offer || offer.status !== 'OPEN') {
            throw new error_1.HttpError(404, 'OFFER_NOT_FOUND');
        }
        if (offer.remainingQty.lt(qty)) {
            throw new error_1.HttpError(400, 'INSUFFICIENT_REMAINING_QTY');
        }
        const remainingQty = offer.remainingQty.sub(qty);
        await tx.p2POffer.update({
            where: { id },
            data: { remainingQty, status: remainingQty.eq(0) ? 'FILLED' : 'OPEN' },
        });
        logger_1.default.info('fillP2POffer.success', { offerId: id });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Room');
    }
};
exports.fillP2POffer = fillP2POffer;
const cancelP2POffer = async (id, userId) => {
    try {
        logger_1.default.debug('cancelP2POffer.start', { offerId: id });
        const offer = await db_1.default.p2POffer.findUnique({ where: { id } });
        if (!offer || offer.status !== 'OPEN') {
            throw new error_1.HttpError(404, 'OFFER_NOT_FOUND');
        }
        if (offer.ownerId !== userId) {
            throw new error_1.HttpError(403, 'FORBIDDEN');
        }
        return db_1.default.p2POffer.update({
            where: { id },
            data: { status: 'CANCELLED' },
        });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Room');
    }
};
exports.cancelP2POffer = cancelP2POffer;
const listP2POffers = async (req) => {
    try {
        const { query, cursor, limit, sort } = req.query;
        logger_1.default.debug('getP2POffers.start', { query, cursor, limit, sort });
        const baseWhere = (0, filter_parser_1.buildWhere)({ query });
        const isAdmin = (0, permission_service_1.hasRole)('ADMIN');
        const where = {
            ...baseWhere,
            ...(isAdmin ? {} : { status: 'OPEN' }),
        };
        const orderByRaw = (0, order_by_1.buildOrderBy)(sort, offer_config_1.P2POFFER_SORT_CFG, offer_config_1.P2POFFER_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const offers = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: db_1.default.p2POffer.findMany,
            sortCfg: offer_config_1.P2POFFER_SORT_CFG,
            cursorDefaults: offer_config_1.P2POFFER_CURSOR_DEFAULTS,
            where,
            orderByRaw,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
        });
        logger_1.default.info('getP2POffers.success', { count: offers.data.length });
        return offers;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Room');
    }
};
exports.listP2POffers = listP2POffers;
//# sourceMappingURL=offer.service.js.map