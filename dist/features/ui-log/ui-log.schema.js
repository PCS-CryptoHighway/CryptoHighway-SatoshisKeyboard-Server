"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.listUiLogQuerySchema = exports.createUiLogRequestSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.createUiLogRequestSchema = zod_1.default.object({
    body: zod_1.default
        .object({
        message: zod_1.default.string().min(1, 'message is required'),
        stack: zod_1.default.string().optional(),
        url: zod_1.default.string().optional(),
        userAgent: zod_1.default.string().optional(),
        appVersion: zod_1.default.string().optional(),
        locale: zod_1.default.string().optional(),
        meta: zod_1.default.record(zod_1.default.any()).optional(),
        userId: zod_1.default.string().optional(), // client optionally sends; we don't trust for auth
    })
        .strict(),
});
exports.listUiLogQuerySchema = zod_1.default.object({
    from: zod_1.default.string().datetime().optional(),
    to: zod_1.default.string().datetime().optional(),
    limit: zod_1.default
        .string()
        .optional()
        .transform(v => (v ? Number(v) : undefined))
        .refine(v => v === undefined || (Number.isInteger(v) && v > 0 && v <= 200), 'limit must be 1-200'),
});
//# sourceMappingURL=ui-log.schema.js.map