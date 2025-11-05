"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cancelStoreItemBidHandler = exports.pendingStoreItemBidHandler = exports.rejectStoreItemBidHandler = exports.acceptStoreItemBidHandler = exports.listUserStoreBidsHandler = exports.listUserStoreItemBidsHandler = exports.listUserStoreItemsHandler = exports.listUserStorePurchasesHandler = exports.listUserStoreSalesHandler = void 0;
const schema_1 = require("../../../core/types/schema");
const error_1 = require("../../../core/types/error");
const user_store_service_1 = require("./user.store.service");
// Kullanıcının store satışlarını listeler
const listUserStoreSalesHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId) {
            throw new error_1.HttpError(401, 'Unauthorized');
        }
        const parsed = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, user_store_service_1.listUserStoreSales)(userId, parsed);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.listUserStoreSalesHandler = listUserStoreSalesHandler;
// Kullanıcının store satın almalarını listeler
const listUserStorePurchasesHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId) {
            throw new error_1.HttpError(401, 'Unauthorized');
        }
        const parsed = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, user_store_service_1.listUserStorePurchases)(userId, parsed);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.listUserStorePurchasesHandler = listUserStorePurchasesHandler;
// Kullanıcının store item'larını listeler
const listUserStoreItemsHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId) {
            throw new error_1.HttpError(401, 'Unauthorized');
        }
        const parsed = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, user_store_service_1.listUserStoreItems)(userId, parsed);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.listUserStoreItemsHandler = listUserStoreItemsHandler;
// Kullanıcının mağazadaki itemlerine yapılan teklifleri listeler
const listUserStoreItemBidsHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId) {
            throw new error_1.HttpError(401, 'Unauthorized');
        }
        const parsed = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, user_store_service_1.listUserStoreItemBids)(userId, parsed);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.listUserStoreItemBidsHandler = listUserStoreItemBidsHandler;
// Kullanıcının mağazadaki itemlere yaptığı teklifleri listeler
const listUserStoreBidsHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId) {
            throw new error_1.HttpError(401, 'Unauthorized');
        }
        const parsed = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, user_store_service_1.listUserStoreBids)(userId, parsed);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.listUserStoreBidsHandler = listUserStoreBidsHandler;
const acceptStoreItemBidHandler = async (req, res, next) => {
    try {
        const { bidId } = req.params;
        const result = await (0, user_store_service_1.acceptStoreItemBid)(bidId);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.acceptStoreItemBidHandler = acceptStoreItemBidHandler;
const rejectStoreItemBidHandler = async (req, res, next) => {
    try {
        const { bidId } = req.params;
        const result = await (0, user_store_service_1.rejectStoreItemBid)(bidId);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.rejectStoreItemBidHandler = rejectStoreItemBidHandler;
const pendingStoreItemBidHandler = async (req, res, next) => {
    try {
        const { bidId } = req.params;
        const result = await (0, user_store_service_1.pendingStoreItemBid)(bidId);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.pendingStoreItemBidHandler = pendingStoreItemBidHandler;
const cancelStoreItemBidHandler = async (req, res, next) => {
    try {
        const { bidId } = req.params;
        const result = await (0, user_store_service_1.cancelStoreItemBid)(bidId);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.cancelStoreItemBidHandler = cancelStoreItemBidHandler;
//# sourceMappingURL=user.store.controller.js.map