"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.listOfferHandler = void 0;
exports.createOfferHandler = createOfferHandler;
exports.deleteOfferHandler = deleteOfferHandler;
exports.getOfferHandler = getOfferHandler;
exports.acceptOfferHandler = acceptOfferHandler;
const responseModel_1 = require("../../core/rest/responseModel");
const error_1 = require("../../core/types/error");
const offer_service_1 = require("./offer.service");
const schema_1 = require("../../core/types/schema");
const logger_1 = __importDefault(require("../../core/config/logger"));
const builder = new responseModel_1.ResponseModelBuilder();
/** Teklif oluşturur. */
async function createOfferHandler(req, res, next) {
    logger_1.default.debug('offer.create.request', { body: req.body, userId: req.user?.uid });
    const { fromAmount, fromCurrency, toAmount, toCurrency } = req.body;
    const makerId = req.user?.uid;
    if (!makerId)
        throw new error_1.HttpError(403, 'Unauthorized request', undefined, error_1.ErrorCode.INVALID_CREDENTIAL);
    const command = {
        makerId,
        fromAmount,
        fromCurrency,
        toAmount,
        toCurrency,
    };
    try {
        const result = await (0, offer_service_1.createOffer)(command);
        logger_1.default.info('offer.create.success', { offerId: result.id, makerId });
        res.status(201).json(result);
    }
    catch (error) {
        next(error);
    }
}
/** Teklifi CANCELLED durumuna çeker. */
async function deleteOfferHandler(req, res, next) {
    logger_1.default.debug('offer.delete.request', { params: req.params, userId: req.user?.uid });
    const { id } = req.params;
    const command = {
        id,
        status: 'CANCELLED',
    };
    try {
        await (0, offer_service_1.deleteOffer)(command);
        logger_1.default.info('offer.delete.success', { offerId: id });
        res.status(204).send();
    }
    catch (error) {
        next(error);
    }
}
/** Tekil teklif getirir. Includes destekler. */
async function getOfferHandler(req, res, next) {
    logger_1.default.debug('offer.get.request', { params: req.params, query: req.query });
    const { id } = req.params;
    const query = schema_1.requestSchema.parse({ query: req.query });
    try {
        const result = await (0, offer_service_1.getOffer)(id);
        const responseModel = await builder.toModel(result, query);
        logger_1.default.info('offer.get.success', { offerId: id });
        res.status(200).json(responseModel);
    }
    catch (error) {
        next(error);
    }
}
/** Teklif listesini döner (paged/list). */
const listOfferHandler = async (req, res, next) => {
    logger_1.default.debug('offer.list.request', { query: req.query });
    try {
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const pageResult = await (0, offer_service_1.listOffer)(query);
        const response = await builder.toCollectionModel(pageResult, query);
        logger_1.default.info('offer.list.success', { totalItems: pageResult.totalItems });
        res.status(200).json(response);
    }
    catch (error) {
        next(error);
    }
};
exports.listOfferHandler = listOfferHandler;
/** Teklifi kabul eder ve trade oluşturur. */
async function acceptOfferHandler(req, res, next) {
    logger_1.default.debug('offer.accept.request', { params: req.params, userId: req.user?.uid });
    try {
        const { id } = req.params;
        const userId = req.user?.uid;
        if (!userId)
            throw new error_1.HttpError(401, 'Unauthorized request', undefined, error_1.ErrorCode.INVALID_CREDENTIAL);
        const result = await (0, offer_service_1.acceptOffer)(id, userId);
        logger_1.default.info('offer.accept.success', { offerId: id, tradeId: result.id });
        res.status(201).json(result);
    }
    catch (error) {
        next(error);
    }
}
//# sourceMappingURL=offer.controller.js.map