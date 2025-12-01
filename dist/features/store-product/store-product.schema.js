"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateStoreProductCommandSchema = exports.updateStoreProductRequestSchema = exports.createStoreProductCommandSchema = exports.createStoreProductRequestSchema = void 0;
const zod_1 = require("zod");
const client_1 = require("@prisma/client");
exports.createStoreProductRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        internalId: zod_1.z.string().min(1, 'Internal ID is required'),
        googleProductId: zod_1.z.string().min(1, 'Google Product ID is required'),
        appleProductId: zod_1.z.string().min(1, 'Apple Product ID is required'),
        productType: zod_1.z.nativeEnum(client_1.ProductType),
        managementName: zod_1.z.string().min(1, 'Management Name is required'),
        status: zod_1.z.nativeEnum(client_1.StoreProductStatus),
        priceTier: zod_1.z.string().min(1, 'Price Tier is required'),
    }),
});
exports.createStoreProductCommandSchema = zod_1.z.object({
    internalId: zod_1.z.string().min(1, 'Internal ID is required'),
    googleProductId: zod_1.z.string().min(1, 'Google Product ID is required'),
    appleProductId: zod_1.z.string().min(1, 'Apple Product ID is required'),
    productType: zod_1.z.nativeEnum(client_1.ProductType),
    managementName: zod_1.z.string().min(1, 'Management Name is required'),
    status: zod_1.z.nativeEnum(client_1.StoreProductStatus),
    priceTier: zod_1.z.string().min(1, 'Price Tier is required'),
});
exports.updateStoreProductRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        productType: zod_1.z.nativeEnum(client_1.ProductType).optional(),
        managementName: zod_1.z.string().min(1, 'Management Name is required').optional(),
        status: zod_1.z.nativeEnum(client_1.StoreProductStatus).optional(),
        priceTier: zod_1.z.string().min(1, 'Price Tier is required').optional(),
        googleProductId: zod_1.z.string().min(1, 'Google Product ID cannot blank').optional(),
        appleProductId: zod_1.z.string().min(1, 'Apple Product ID cannot blank').optional(),
    }),
});
exports.updateStoreProductCommandSchema = zod_1.z.object({
    id: zod_1.z.string().min(1, 'ID is required'),
    productType: zod_1.z.nativeEnum(client_1.ProductType).optional(),
    managementName: zod_1.z.string().min(1, 'Management Name is required').optional(),
    status: zod_1.z.nativeEnum(client_1.StoreProductStatus).optional(),
    priceTier: zod_1.z.string().min(1, 'Price Tier is required').optional(),
    googleProductId: zod_1.z.string().min(1, 'Google Product ID cannot blank').optional(),
    appleProductId: zod_1.z.string().min(1, 'Apple Product ID cannot blank').optional(),
});
//# sourceMappingURL=store-product.schema.js.map