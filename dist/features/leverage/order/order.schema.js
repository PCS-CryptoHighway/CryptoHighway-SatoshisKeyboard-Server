"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.editOrderCommandSchema = exports.editOrderRequestSchema = exports.createOrderCommandSchema = exports.createOrderRequestSchema = void 0;
const client_1 = require("@prisma/client");
const library_1 = require("@prisma/client/runtime/library");
const zod_1 = __importDefault(require("zod"));
exports.createOrderRequestSchema = zod_1.default
    .object({
    body: zod_1.default
        .object({
        symbol: zod_1.default
            .string()
            .min(1, 'Symbol is required')
            .transform(s => s.toUpperCase().trim()),
        side: zod_1.default.nativeEnum(client_1.PositionSide),
        type: zod_1.default.nativeEnum(client_1.OrderType),
        // Not: optional, ama boş string gelirse invalid olsun
        price: zod_1.default.preprocess(v => (v === '' ? undefined : v), zod_1.default.coerce.string().optional()),
        mode: zod_1.default.literal(client_1.PositionMode.MARKET), // TODO: Add crypto market mode
        marginUsd: zod_1.default.coerce.string().refine(v => !Number.isNaN(Number(v)) && Number(v) > 0, {
            message: 'Margin must be greater than 0',
        }),
        leverage: zod_1.default.number().int().min(1, 'Leverage must be >= 1').max(1000, 'Leverage too high'),
    })
        .strict(),
})
    .superRefine(({ body }, ctx) => {
    const { type, price } = body;
    if (type === 'LIMIT' && (price == null || String(price).trim() === '')) {
        ctx.addIssue({
            code: zod_1.default.ZodIssueCode.custom,
            message: 'Price is required for LIMIT orders',
            path: ['body', 'price'],
        });
    }
    if (type === 'MARKET' && price != null) {
        ctx.addIssue({
            code: zod_1.default.ZodIssueCode.custom,
            message: 'Price must not be provided for MARKET orders',
            path: ['body', 'price'],
        });
    }
});
/** ---------- COMMAND ---------- */
exports.createOrderCommandSchema = zod_1.default
    .object({
    symbol: zod_1.default
        .string()
        .min(1)
        .transform(s => s.toUpperCase().trim()),
    side: zod_1.default.nativeEnum(client_1.PositionSide),
    type: zod_1.default.nativeEnum(client_1.OrderType),
    mode: zod_1.default.nativeEnum(client_1.PositionMode),
    price: zod_1.default
        .preprocess(v => (v === '' ? undefined : v), zod_1.default.string().optional())
        .refine(v => v === undefined || (!Number.isNaN(Number(v)) && Number(v) > 0), {
        message: 'Price must be a positive number',
    })
        .transform(v => (v ? new library_1.Decimal(v) : undefined)),
    marginUsd: zod_1.default
        .string()
        .refine(v => !Number.isNaN(Number(v)) && Number(v) > 0, {
        message: 'Margin must be a positive number',
    })
        .transform(v => new library_1.Decimal(v)),
    leverage: zod_1.default.number().int().min(1).max(1000),
    userId: zod_1.default.string().min(1),
    source: zod_1.default.nativeEnum(client_1.OrderSource),
})
    .superRefine((cmd, ctx) => {
    if (cmd.type === 'LIMIT' && !cmd.price) {
        ctx.addIssue({
            code: zod_1.default.ZodIssueCode.custom,
            message: 'Price required for LIMIT orders',
            path: ['price'],
        });
    }
    if (cmd.type === 'MARKET' && cmd.price) {
        ctx.addIssue({
            code: zod_1.default.ZodIssueCode.custom,
            message: 'Price not allowed for MARKET orders',
            path: ['price'],
        });
    }
})
    .transform(cmd => ({
    ...cmd,
    sizeUsd: cmd.marginUsd.mul(cmd.leverage),
}));
exports.editOrderRequestSchema = zod_1.default.object({
    body: zod_1.default.object({
        takeProfitPrice: zod_1.default.preprocess(v => (v === '' ? undefined : v), zod_1.default.string().optional()),
        stopLossPrice: zod_1.default.preprocess(v => (v === '' ? undefined : v), zod_1.default.string().optional()),
    }),
});
exports.editOrderCommandSchema = zod_1.default
    .object({
    takeProfitPrice: zod_1.default
        .preprocess(v => (v === '' ? undefined : v), zod_1.default.string().optional())
        .refine(v => v === undefined || (!Number.isNaN(Number(v)) && Number(v) > 0), {
        message: 'takeProfitPrice must be a positive number',
    })
        .transform(v => (v ? new library_1.Decimal(v) : undefined)),
    stopLossPrice: zod_1.default
        .preprocess(v => (v === '' ? undefined : v), zod_1.default.string().optional())
        .refine(v => v === undefined || (!Number.isNaN(Number(v)) && Number(v) > 0), {
        message: 'stopLossPrice must be a positive number',
    })
        .transform(v => (v ? new library_1.Decimal(v) : undefined)),
})
    .superRefine(({ takeProfitPrice, stopLossPrice }, ctx) => {
    if (takeProfitPrice === undefined && stopLossPrice === undefined) {
        ctx.addIssue({
            code: zod_1.default.ZodIssueCode.custom,
            message: 'Nothing to update — no TP or SL provided',
            path: [],
        });
    }
});
//# sourceMappingURL=order.schema.js.map