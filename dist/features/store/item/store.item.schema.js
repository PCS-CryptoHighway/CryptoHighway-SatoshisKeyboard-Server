"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.bidStoreItemCommandSchema = exports.bidStoreItemRequestSchema = exports.marketBuyRequestSchema = exports.purchaseStoreItemRequestSchema = exports.getStoreItemRequestSchema = exports.deleteStoreItemRequestSchema = exports.createStoreItemCommandSchema = exports.createStoreItemRequestSchema = void 0;
const client_1 = require("@prisma/client");
const zod_1 = require("zod");
const schema_1 = require("../../../core/types/schema");
exports.createStoreItemRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        userItemId: zod_1.z.string().min(1, 'itemId is required'),
        price: zod_1.z.string().refine(val => !isNaN(Number(val)) && Number(val) > 0, {
            message: 'price must be a positive number',
        }),
        quantity: zod_1.z.number().min(1, 'quantity must be a positive number'),
        note: zod_1.z.string().optional(),
    }),
});
exports.createStoreItemCommandSchema = zod_1.z.object({
    userItemId: zod_1.z.string().min(1, 'userItemId is required'),
    sellerId: zod_1.z.string().min(1, 'sellerId is required'),
    price: zod_1.z.string().refine(val => !isNaN(Number(val)) && Number(val) > 0, {
        message: 'price must be a positive number',
    }),
    quantity: zod_1.z.number().min(1, 'quantity must be a positive number'),
    note: zod_1.z.string().optional(),
});
exports.deleteStoreItemRequestSchema = schema_1.idParamSchema;
exports.getStoreItemRequestSchema = schema_1.idParamSchema;
exports.purchaseStoreItemRequestSchema = schema_1.idParamSchema;
/**
 * Market-buy: cascading fill (en ucuz ACTIVE order'lardan başla).
 *
 * İki giriş yolu:
 *   A) Direct: itemCode + level (örn. dedicated "Buy Boost Scrolls" entry'si)
 *   B) Reference: referenceStoreItemId (per-order tap UX — backend itemCode+level'i resolve eder)
 *
 * En az birinin verilmesi zorunlu. İkisi birden verilirse referenceStoreItemId öncelikli.
 */
exports.marketBuyRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        itemCode: zod_1.z.string().min(1).optional(),
        level: zod_1.z.number().int().min(0).optional(),
        referenceStoreItemId: zod_1.z.string().min(1).optional(),
        quantity: zod_1.z.number().int().min(1, 'quantity must be a positive integer'),
    }).refine(data => data.itemCode !== undefined || data.referenceStoreItemId !== undefined, { message: 'Either itemCode or referenceStoreItemId is required' }),
});
exports.bidStoreItemRequestSchema = schema_1.idParamSchema.extend({
    body: zod_1.z.object({
        bid: zod_1.z.string().refine(val => !isNaN(Number(val)) && Number(val) > 0, {
            message: 'bid must be a positive number',
        }),
        note: zod_1.z.string().optional(),
    }),
});
exports.bidStoreItemCommandSchema = zod_1.z.object({
    storeItemId: zod_1.z.string().min(1, 'storeItemId is required'),
    bidderId: zod_1.z.string().min(1, 'bidderId is required'),
    bid: zod_1.z
        .string()
        .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
        message: 'bid must be a positive number',
    })
        .transform(val => new client_1.Prisma.Decimal(val)),
    note: zod_1.z.string().optional(),
});
//# sourceMappingURL=store.item.schema.js.map