"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAllPurchasesHandler = exports.purchaseHandler = void 0;
const purchase_service_1 = require("./purchase.service");
const error_1 = require("../../core/types/error");
const schema_1 = require("../../core/types/schema");
//TODO: production birleşmesinde önce migration test veritabanına uygulanması gerekiyor, store product topup ve caravan-item refactor edildi tablolar tamamen temizlenmeli
const purchaseHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId)
            throw new error_1.HttpError(401, 'unauthorized request');
        const result = await (0, purchase_service_1.purchase)({
            ...req.body,
            userId: userId,
        });
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.purchaseHandler = purchaseHandler;
const getAllPurchasesHandler = async (req, res, next) => {
    try {
        const parsed = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, purchase_service_1.getAllPurchases)(parsed);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.getAllPurchasesHandler = getAllPurchasesHandler;
//# sourceMappingURL=purchase.controller.js.map