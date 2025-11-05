"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteStoreProductHandler = exports.updateStoreProductHandler = exports.getStoreProductHandler = exports.getStoreProductsHandler = exports.createStoreProductHandler = void 0;
const store_product_service_1 = require("./store-product.service");
//TODO: Testler yazılacak, google ve apple store hesapları açıldıktan sonra sync edilecek
const createStoreProductHandler = async (req, res, next) => {
    try {
        const storeProduct = await (0, store_product_service_1.createStoreProduct)(req.body);
        res.status(201).json({ data: storeProduct });
    }
    catch (error) {
        next(error);
    }
};
exports.createStoreProductHandler = createStoreProductHandler;
const getStoreProductsHandler = async (req, res, next) => {
    try {
        const storeProducts = await (0, store_product_service_1.getStoreProducts)();
        res.status(200).json({ data: storeProducts });
    }
    catch (error) {
        next(error);
    }
};
exports.getStoreProductsHandler = getStoreProductsHandler;
const getStoreProductHandler = async (req, res, next) => {
    try {
        const { id } = req.params;
        const storeProduct = await (0, store_product_service_1.getStoreProduct)(id);
        res.status(200).json({ data: storeProduct });
    }
    catch (error) {
        next(error);
    }
};
exports.getStoreProductHandler = getStoreProductHandler;
const updateStoreProductHandler = async (req, res, next) => {
    try {
        const storeProduct = await (0, store_product_service_1.updateStoreProduct)({ ...req.body, id: req.params.id });
        res.status(200).json({ data: storeProduct });
    }
    catch (error) {
        next(error);
    }
};
exports.updateStoreProductHandler = updateStoreProductHandler;
const deleteStoreProductHandler = async (req, res, next) => {
    try {
        const { id } = req.params;
        await (0, store_product_service_1.deleteStoreProduct)(id);
        res.status(204).send();
    }
    catch (error) {
        next(error);
    }
};
exports.deleteStoreProductHandler = deleteStoreProductHandler;
//# sourceMappingURL=store-product.controller.js.map