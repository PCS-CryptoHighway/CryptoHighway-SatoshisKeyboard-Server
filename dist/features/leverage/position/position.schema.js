"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.closeAllPositionsSchema = exports.closePositionCommandSchema = exports.addOrderCommandSchema = exports.addOrderRequestSchema = exports.createPositionCommandSchema = void 0;
const client_1 = require("@prisma/client");
const library_1 = require("@prisma/client/runtime/library");
const zod_1 = __importDefault(require("zod"));
exports.createPositionCommandSchema = zod_1.default
    .object({
    orderId: zod_1.default.string().min(1, 'Order ID is required'),
    symbol: zod_1.default
        .string()
        .min(1, 'Symbol is required')
        .transform(s => s.toUpperCase().trim()),
    side: zod_1.default.nativeEnum(client_1.PositionSide),
    leverage: zod_1.default.number().int().min(1, 'Leverage must be greater than 0').max(1000),
    mode: zod_1.default.literal(client_1.PositionMode.MARKET), // TODO: Add crypto market mode
    marginUsd: zod_1.default
        .string()
        .refine(v => !Number.isNaN(Number(v)) && Number(v) > 0, {
        message: 'marginUsd must be a positive number',
    })
        .transform(v => new library_1.Decimal(v)),
    fee: zod_1.default.number().int().min(0, 'Fee must be greater than 0').max(1000),
    entryPrice: zod_1.default
        .string()
        .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
        message: 'entryPrice must be a positive number',
    })
        .transform(val => new library_1.Decimal(val)),
    userId: zod_1.default.string().min(1, 'User ID is required'),
    source: zod_1.default.nativeEnum(client_1.OrderSource).default(client_1.OrderSource.MARKETPLACE),
    stopLossPrice: zod_1.default
        .preprocess(v => (v === '' ? undefined : v), zod_1.default.string().optional())
        .refine(v => v === undefined || (!Number.isNaN(Number(v)) && Number(v) > 0), {
        message: 'stopLossPrice must be a positive number',
    })
        .transform(v => (v ? new library_1.Decimal(v) : undefined)),
    takeProfitPrice: zod_1.default
        .preprocess(v => (v === '' ? undefined : v), zod_1.default.string().optional())
        .refine(v => v === undefined || (!Number.isNaN(Number(v)) && Number(v) > 0), {
        message: 'takeProfitPrice must be a positive number',
    })
        .transform(v => (v ? new library_1.Decimal(v) : undefined)),
})
    .strict()
    .transform(cmd => ({
    ...cmd,
    sizeUsd: cmd.marginUsd.mul(cmd.leverage),
}));
exports.addOrderRequestSchema = zod_1.default.object({
    body: zod_1.default.object({
        takeProfitPrice: zod_1.default.preprocess(v => (v === '' ? undefined : v), zod_1.default.string().optional()),
        stopLossPrice: zod_1.default.preprocess(v => (v === '' ? undefined : v), zod_1.default.string().optional()),
    }),
});
exports.addOrderCommandSchema = zod_1.default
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
exports.closePositionCommandSchema = zod_1.default.object({
    positionId: zod_1.default.string().min(1, 'Position ID is required'),
    closePrice: zod_1.default
        .string()
        .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
        message: 'closePrice must be a positive number',
    })
        .optional()
        .transform(val => (val ? new library_1.Decimal(val) : undefined)),
    closeReason: zod_1.default.nativeEnum(client_1.PositionCloseReason),
    userId: zod_1.default.string().min(1, 'User ID is required'),
});
exports.closeAllPositionsSchema = zod_1.default.object({
    side: zod_1.default.nativeEnum(client_1.PositionSide).optional(),
});
//# sourceMappingURL=position.schema.js.map