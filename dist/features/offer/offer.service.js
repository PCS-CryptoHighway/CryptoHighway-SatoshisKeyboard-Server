"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.acceptOffer = exports.listOffer = exports.getOffer = exports.deleteOffer = exports.createOffer = void 0;
const client_1 = require("@prisma/client");
const db_1 = __importDefault(require("../../core/config/db"));
const logger_1 = __importDefault(require("../../core/config/logger"));
const rules_service_1 = require("../../core/services/rules.service");
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const validate_1 = require("../../utils/validate");
const offer_mapper_1 = require("./offer.mapper");
const offer_schema_1 = require("./offer.schema");
const offer_utils_1 = require("./offer.utils");
const permission_service_1 = require("../../core/services/permission.service");
const crypto_1 = __importDefault(require("crypto"));
/** Teklif oluşturma use-case'i. İş kuralları ve fonlama mantığı içerir. */
const createOffer = async (data) => {
    try {
        (0, permission_service_1.ensurePermission)('offer/CREATE', { allowRoles: ['USER'] });
        logger_1.default.debug('offer.create.validate', { data });
        const parsed = (0, validate_1.validate)(offer_schema_1.createOfferCommandSchema, data);
        const entity = (0, offer_mapper_1.toEntity)(parsed);
        const [ok, err] = await rules_service_1.rulesService.runRules('offer.create', entity);
        if (!ok)
            throw err;
        const created = await db_1.default.$transaction(async (tx) => {
            let fundingStatus = 'FUNDED';
            let escrowRef = null;
            if ((0, offer_utils_1.isIngame)(entity.fromCurrency)) {
                logger_1.default.debug('offer.create.reserve_ingame.start', { makerId: entity.makerId });
                await (0, offer_utils_1.debitIngameBalance)(tx, entity.makerId, entity.fromCurrency, entity.fromAmount);
                logger_1.default.info('offer.create.reserve_ingame', {
                    makerId: entity.makerId,
                    currency: entity.fromCurrency,
                    amount: entity.fromAmount.toString?.() ?? String(entity.fromAmount),
                });
            }
            else if ((0, offer_utils_1.isCoin)(entity.fromCurrency)) {
                fundingStatus = 'PENDING_FUNDS';
                escrowRef = crypto_1.default.randomUUID();
                const w = await tx.wallet.findUnique({ where: { userId: entity.makerId } });
                if (!w?.solanaPublicKey) {
                    throw new error_1.HttpError(422, 'Maker wallet missing solanaWalletAddress for coin funding');
                }
                logger_1.default.info('offer.create.pending_funds', {
                    makerId: entity.makerId,
                    currency: entity.fromCurrency,
                    amount: entity.fromAmount.toString?.() ?? String(entity.fromAmount),
                    escrowRef,
                });
            }
            else {
                throw new error_1.HttpError(422, `Unsupported fromCurrency: ${entity.fromCurrency}`);
            }
            const result = await tx.exchangeOffer.create({
                data: {
                    ...entity,
                    fundingStatus,
                    escrowRef,
                },
            });
            logger_1.default.info('offer.create.success', {
                offerId: result.id,
                makerId: result.makerId,
                fromCurrency: result.fromCurrency,
                toCurrency: result.toCurrency,
                fundingStatus: result.fundingStatus,
            });
            return result;
        });
        return created;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Offer');
    }
};
exports.createOffer = createOffer;
/** Teklifi CANCELLED durumuna çeker, gerekli iade işlemlerini yapar. */
const deleteOffer = async (command) => {
    try {
        (0, permission_service_1.ensurePermission)('offer/DELETE', { allowRoles: ['USER'] });
        logger_1.default.debug('offer.delete.start', { id: command.id });
        const result = await db_1.default.$transaction(async (tx) => {
            const offer = await tx.exchangeOffer.findUnique({ where: { id: command.id } });
            if (!offer)
                throw new error_1.HttpError(404, 'Offer not found');
            const [ok, error] = await rules_service_1.rulesService.runRules('offer.delete', offer);
            if (!ok)
                throw error;
            if (offer.status !== 'OPEN')
                throw new error_1.HttpError(409, 'Only OPEN offers can be cancelled');
            const activeTrades = await tx.exchangeTrade.count({
                where: {
                    offerId: offer.id,
                    status: { in: [client_1.TradeStatus.PENDING] },
                },
            });
            if (activeTrades > 0)
                throw new error_1.HttpError(409, 'Offer has active trade(s); cannot cancel');
            if ((0, offer_utils_1.isIngame)(offer.fromCurrency)) {
                await (0, offer_utils_1.creditIngameBalance)(tx, offer.makerId, offer.fromCurrency, offer.fromAmount);
                logger_1.default.info('offer.cancel.refund_ingame');
            }
            else if ((0, offer_utils_1.isCoin)(offer.fromCurrency)) {
                logger_1.default.info('offer.cancel.coin_mock_refund', {
                    offerId: offer.id,
                    currency: offer.fromCurrency,
                    amount: offer.fromAmount.toString(),
                    escrowRef: offer.escrowRef ?? null,
                });
            }
            else {
                throw new error_1.HttpError(422, `Unsupported fromCurrency: ${offer.fromCurrency}`);
            }
            const updated = await tx.exchangeOffer.update({
                where: { id: offer.id },
                data: { ...command },
            });
            logger_1.default.info('offer.cancel.success', { offerId: updated.id, status: updated.status });
            return updated;
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Offer');
    }
};
exports.deleteOffer = deleteOffer;
/** Tekil teklif sorgusu. */
const getOffer = async (id) => {
    try {
        (0, permission_service_1.ensurePermission)('offer/READ', { allowRoles: ['USER', 'ADMIN'] });
        logger_1.default.debug('offer.get.start', { id });
        const result = await db_1.default.exchangeOffer.findUnique({
            where: { id },
        });
        if (!result)
            throw new error_1.HttpError(404, `Offer with id: ${id} is not found`);
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Offer');
    }
};
exports.getOffer = getOffer;
//FIXME: yeni dynamic query yapısına göre güncellenecek
/** Teklif listeleme. */
const listOffer = async (req) => {
    const { search, query, page, size, sort } = req.query;
    try {
        (0, permission_service_1.ensurePermission)('offer/QUERY', { allowRoles: ['USER', 'ADMIN'] });
        logger_1.default.debug('offer.list.start', { search, query, page, size, sort });
        const isPaged = page !== undefined && size !== undefined;
        const [items, totalItems] = await Promise.all([
            db_1.default.exchangeOffer.findMany({
                ...(isPaged ? { skip: (page - 1) * size, take: size } : {}),
            }),
            db_1.default.exchangeOffer.count(),
        ]);
        if (isPaged) {
            const safeSize = Math.max(size, 1);
            const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
            const pageResult = {
                data: items,
                page: page,
                size: safeSize,
                totalItems,
                totalPages,
                hasNextPage: page < totalPages,
                hasPrevPage: page > 1,
            };
            return pageResult;
        }
        const listResult = {
            data: items,
            totalItems,
        };
        return listResult;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Offer');
    }
};
exports.listOffer = listOffer;
/** Teklifi kabul eder ve ticareti tamamlar. */
const acceptOffer = async (offerId, takerId) => {
    try {
        (0, permission_service_1.ensurePermission)('offer/ACCEPT', { allowRoles: ['USER'] });
        logger_1.default.debug('offer.accept.start', { offerId, takerId });
        const result = await db_1.default.$transaction(async (tx) => {
            const offer = await tx.exchangeOffer.findUnique({ where: { id: offerId } });
            if (!offer)
                throw new error_1.HttpError(404, 'Offer not found');
            if (offer.status !== 'OPEN')
                throw new error_1.HttpError(409, 'Offer is not OPEN');
            if (offer.makerId === takerId)
                throw new error_1.HttpError(409, 'Maker cannot accept own offer');
            const fromIsIngame = (0, offer_utils_1.isIngame)(offer.fromCurrency);
            const toIsIngame = (0, offer_utils_1.isIngame)(offer.toCurrency);
            if (!fromIsIngame || !toIsIngame) {
                throw new error_1.HttpError(422, 'Coin settlement not supported yet');
            }
            await (0, offer_utils_1.debitIngameBalance)(tx, takerId, offer.toCurrency, offer.toAmount);
            await (0, offer_utils_1.creditIngameBalance)(tx, offer.makerId, offer.toCurrency, offer.toAmount);
            await (0, offer_utils_1.creditIngameBalance)(tx, takerId, offer.fromCurrency, offer.fromAmount);
            const updatedOfferRes = await tx.exchangeOffer.updateMany({
                where: { id: offer.id, status: 'OPEN' },
                data: { status: 'FILLED' },
            });
            if (updatedOfferRes.count !== 1) {
                throw new error_1.HttpError(409, 'Offer was modified concurrently');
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
            logger_1.default.info('offer.accept.success', {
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
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Offer');
    }
};
exports.acceptOffer = acceptOffer;
//# sourceMappingURL=offer.service.js.map