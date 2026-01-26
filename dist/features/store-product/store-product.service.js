"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteStoreProduct = exports.updateStoreProduct = exports.existsStoreProduct = exports.getStoreProduct = exports.getStoreProducts = exports.createStoreProduct = void 0;
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const store_product_schema_1 = require("./store-product.schema");
const validate_1 = require("../../utils/validate");
const db_1 = __importDefault(require("../../core/config/db"));
const permission_service_1 = require("../../core/services/permission.service");
const createStoreProduct = async (data) => {
    try {
        const parsed = (0, validate_1.validate)(store_product_schema_1.createStoreProductCommandSchema, data);
        (0, permission_service_1.ensurePermission)('storeProduct/CREATE', { allowRoles: ['ADMIN'] });
        const storeProduct = await db_1.default.storeProduct.create({
            data: {
                ...parsed,
            },
        });
        return storeProduct;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'StoreProduct');
    }
};
exports.createStoreProduct = createStoreProduct;
const getStoreProducts = async () => {
    try {
        // Mobile client (USER) subscription ekranında planları gösterebilmek için READ izni USER'a da açık olmalı.
        (0, permission_service_1.ensurePermission)('storeProduct/READ', { allowRoles: ['ADMIN', 'USER'] });
        const storeProducts = await db_1.default.storeProduct.findMany({
            include: {
                // Subscription ekranı için gerekli
                subscriptionPlans: true,
            },
        });
        return storeProducts;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'StoreProduct');
    }
};
exports.getStoreProducts = getStoreProducts;
const getStoreProduct = async (id) => {
    try {
        (0, permission_service_1.ensurePermission)('storeProduct/READ', { allowRoles: ['ADMIN', 'USER'] });
        const storeProduct = await db_1.default.storeProduct.findUnique({
            where: { id },
            include: {
                subscriptionPlans: true,
            },
        });
        if (!storeProduct)
            throw new error_1.HttpError(404, 'Store product not found');
        return storeProduct;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'StoreProduct');
    }
};
exports.getStoreProduct = getStoreProduct;
const existsStoreProduct = async (id) => {
    try {
        (0, permission_service_1.ensurePermission)('storeProduct/READ', { allowRoles: ['ADMIN'] });
        const exists = await db_1.default.storeProduct.findFirst({
            where: { id },
            select: { id: true },
        });
        return !!exists;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'StoreProduct');
    }
};
exports.existsStoreProduct = existsStoreProduct;
const updateStoreProduct = async (data) => {
    try {
        (0, permission_service_1.ensurePermission)('storeProduct/UPDATE', { allowRoles: ['ADMIN'] });
        const parsed = (0, validate_1.validate)(store_product_schema_1.updateStoreProductCommandSchema, data);
        const storeProduct = await db_1.default.storeProduct.update({
            where: { id: parsed.id },
            data: parsed,
        });
        return storeProduct;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'StoreProduct');
    }
};
exports.updateStoreProduct = updateStoreProduct;
const deleteStoreProduct = async (id) => {
    try {
        (0, permission_service_1.ensurePermission)('storeProduct/DELETE', { allowRoles: ['ADMIN'] });
        await db_1.default.storeProduct.delete({ where: { id } });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'StoreProduct');
    }
};
exports.deleteStoreProduct = deleteStoreProduct;
//# sourceMappingURL=store-product.service.js.map