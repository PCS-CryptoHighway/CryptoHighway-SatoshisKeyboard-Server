"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.bidStoreItemHandler = exports.marketBuyHandler = exports.purchaseStoreItemHandler = exports.listStoreItemsHandler = exports.getStoreItemHandler = exports.deleteStoreItemHandler = exports.createStoreItemHandler = void 0;
const db_1 = __importDefault(require("../../../core/config/db"));
const store_item_service_1 = require("./store.item.service");
const error_1 = require("../../../core/types/error");
const schema_1 = require("../../../core/types/schema");
const createStoreItemHandler = async (req, res, next) => {
    try {
        const { userItemId, currency, price, quantity, note } = req.body;
        const user = req.user?.uid;
        if (!user)
            throw new error_1.HttpError(401, 'unauthorized request');
        const command = {
            userItemId,
            currency,
            price,
            quantity,
            note,
            sellerId: user,
        };
        const result = await (0, store_item_service_1.createStoreItem)(command);
        res.status(201).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.createStoreItemHandler = createStoreItemHandler;
const deleteStoreItemHandler = async (req, res, next) => {
    try {
        const { id } = req.params;
        await (0, store_item_service_1.deleteStoreItem)(id);
        res.status(204).send();
    }
    catch (error) {
        next(error);
    }
};
exports.deleteStoreItemHandler = deleteStoreItemHandler;
const getStoreItemHandler = async (req, res, next) => {
    try {
        const { id } = req.params;
        const result = await (0, store_item_service_1.getStoreItem)(id);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.getStoreItemHandler = getStoreItemHandler;
const listStoreItemsHandler = async (req, res, next) => {
    const query = schema_1.listItemRequestSchema.parse({ query: req.query });
    try {
        const result = await (0, store_item_service_1.listStoreItem)(query);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.listStoreItemsHandler = listStoreItemsHandler;
const purchaseStoreItemHandler = async (req, res, next) => {
    try {
        const { id } = req.params;
        const user = req.user?.uid;
        if (!user)
            throw new error_1.HttpError(401, 'unauthorized request');
        await (0, store_item_service_1.purchaseStoreItem)(id, user);
        res.status(204).send();
    }
    catch (error) {
        next(error);
    }
};
exports.purchaseStoreItemHandler = purchaseStoreItemHandler;
const marketBuyHandler = async (req, res, next) => {
    try {
        const user = req.user?.uid;
        if (!user)
            throw new error_1.HttpError(401, 'unauthorized request');
        const { itemCode, level, referenceStoreItemId, quantity } = req.body;
        let resolvedItemCode = itemCode;
        let resolvedLevel = level ?? 0;
        // Reference path: per-order tap UX — server itemCode+level'i resolve eder.
        if (referenceStoreItemId) {
            const ref = await db_1.default.storeItem.findUnique({
                where: { id: referenceStoreItemId },
                select: {
                    item: { select: { itemCode: true } },
                    userItem: { select: { level: true } },
                },
            });
            if (!ref?.item)
                throw new error_1.HttpError(404, 'Reference order not found');
            resolvedItemCode = ref.item.itemCode;
            resolvedLevel = ref.userItem?.level ?? 0;
        }
        if (!resolvedItemCode) {
            throw new error_1.HttpError(400, 'itemCode or referenceStoreItemId is required');
        }
        const result = await (0, store_item_service_1.marketBuyItem)(user, resolvedItemCode, resolvedLevel, quantity);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.marketBuyHandler = marketBuyHandler;
const bidStoreItemHandler = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { bid } = req.body;
        const user = req.user?.uid;
        if (!user)
            throw new error_1.HttpError(401, 'unauthorized request');
        const result = await (0, store_item_service_1.bidStoreItem)({ storeItemId: id, bidderId: user, bid });
        res.status(201).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.bidStoreItemHandler = bidStoreItemHandler;
//# sourceMappingURL=store.item.controller.js.map