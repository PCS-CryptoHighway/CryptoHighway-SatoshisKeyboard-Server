"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listP2POffersHandler = exports.cancelP2POfferHandler = exports.createP2POfferHandler = void 0;
const offer_service_1 = require("./offer.service");
const schema_1 = require("../../../core/types/schema");
const error_1 = require("../../../core/types/error");
//TODO: Testler Yazılacak
const createP2POfferHandler = async (req, res, next) => {
    try {
        const result = await (0, offer_service_1.createP2POffer)({
            ...req.body,
            ownerId: req.user?.uid,
        });
        res.status(201).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.createP2POfferHandler = createP2POfferHandler;
const cancelP2POfferHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId) {
            throw new error_1.HttpError(403, 'Unauthorized request', undefined, error_1.ErrorCode.INVALID_CREDENTIAL);
        }
        await (0, offer_service_1.cancelP2POffer)(req.params.id, userId);
        res.status(204).send();
    }
    catch (error) {
        next(error);
    }
};
exports.cancelP2POfferHandler = cancelP2POfferHandler;
const listP2POffersHandler = async (req, res, next) => {
    try {
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, offer_service_1.listP2POffers)(query);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.listP2POffersHandler = listP2POffersHandler;
//# sourceMappingURL=offer.controller.js.map