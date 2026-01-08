"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.marketSellCommandSchema = exports.marketBuyCommandSchema = exports.cancelMarketOrderCommandSchema = exports.createMarketOrderCommandSchema = exports.marketSellRequestSchema = exports.marketBuyRequestSchema = exports.getMarketQuoteRequestSchema = exports.cancelMarketOrderRequestSchema = exports.createMarketOrderRequestSchema = void 0;
const client_1 = require("@prisma/client");
const zod_1 = require("zod");
const schema_1 = require("../../../core/types/schema");
// ===================== REQUEST SCHEMAS =====================
exports.createMarketOrderRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        tradePairId: zod_1.z.string().uuid('tradePairId must be a valid UUID'),
        side: zod_1.z.enum(['BUY', 'SELL']),
        type: zod_1.z.enum(['LIMIT', 'MARKET']),
        price: zod_1.z
            .string()
            .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
            message: 'price must be a positive number',
        })
            .optional(),
        quantity: zod_1.z.number().int().min(1, 'quantity must be at least 1'),
    }),
});
exports.cancelMarketOrderRequestSchema = schema_1.idParamSchema;
exports.getMarketQuoteRequestSchema = zod_1.z.object({
    query: zod_1.z.object({
        tradePairId: zod_1.z.string().uuid('tradePairId must be a valid UUID'),
        side: zod_1.z.enum(['BUY', 'SELL']),
        quantity: zod_1.z.coerce.number().int().min(1, 'quantity must be at least 1'),
    }),
});
exports.marketBuyRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        tradePairId: zod_1.z.string().uuid('tradePairId must be a valid UUID'),
        quantity: zod_1.z.number().int().min(1, 'quantity must be at least 1'),
        maxPrice: zod_1.z
            .string()
            .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
            message: 'maxPrice must be a positive number',
        })
            .optional(),
    }),
});
exports.marketSellRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        tradePairId: zod_1.z.string().uuid('tradePairId must be a valid UUID'),
        quantity: zod_1.z.number().int().min(1, 'quantity must be at least 1'),
        minPrice: zod_1.z
            .string()
            .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
            message: 'minPrice must be a positive number',
        })
            .optional(),
    }),
});
// ===================== COMMAND SCHEMAS =====================
exports.createMarketOrderCommandSchema = zod_1.z.object({
    userId: zod_1.z.string().min(1, 'userId is required'),
    tradePairId: zod_1.z.string().uuid('tradePairId must be a valid UUID'),
    side: zod_1.z.enum(['BUY', 'SELL']),
    type: zod_1.z.enum(['LIMIT', 'MARKET']),
    price: zod_1.z
        .string()
        .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
        message: 'price must be a positive number',
    })
        .transform(val => new client_1.Prisma.Decimal(val))
        .optional(),
    quantity: zod_1.z.number().int().min(1, 'quantity must be at least 1'),
});
exports.cancelMarketOrderCommandSchema = zod_1.z.object({
    orderId: zod_1.z.string().uuid('orderId must be a valid UUID'),
    userId: zod_1.z.string().min(1, 'userId is required'),
});
exports.marketBuyCommandSchema = zod_1.z.object({
    userId: zod_1.z.string().min(1, 'userId is required'),
    tradePairId: zod_1.z.string().uuid('tradePairId must be a valid UUID'),
    quantity: zod_1.z.number().int().min(1, 'quantity must be at least 1'),
    maxPrice: zod_1.z
        .string()
        .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
        message: 'maxPrice must be a positive number',
    })
        .transform(val => new client_1.Prisma.Decimal(val))
        .optional(),
});
exports.marketSellCommandSchema = zod_1.z.object({
    userId: zod_1.z.string().min(1, 'userId is required'),
    tradePairId: zod_1.z.string().uuid('tradePairId must be a valid UUID'),
    quantity: zod_1.z.number().int().min(1, 'quantity must be at least 1'),
    minPrice: zod_1.z
        .string()
        .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
        message: 'minPrice must be a positive number',
    })
        .transform(val => new client_1.Prisma.Decimal(val))
        .optional(),
});
//# sourceMappingURL=market.order.schema.js.map