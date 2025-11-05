"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApiKeyCommandSchema = exports.createApiKeyRequestSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.createApiKeyRequestSchema = zod_1.default.object({
    body: zod_1.default.object({
        name: zod_1.default.string(),
        scopes: zod_1.default.array(zod_1.default.string()),
        owner: zod_1.default.string(),
        expiresAt: zod_1.default.coerce.date().optional(),
        rateLimitPerMin: zod_1.default.number().optional(),
        metadata: zod_1.default.record(zod_1.default.string(), zod_1.default.any()).optional(),
    }),
});
exports.createApiKeyCommandSchema = zod_1.default.object({
    name: zod_1.default.string(),
    scopes: zod_1.default.array(zod_1.default.string()),
    owner: zod_1.default.string(),
    expiresAt: zod_1.default.date().optional(),
    rateLimitPerMin: zod_1.default.number().optional(),
    metadata: zod_1.default.record(zod_1.default.string(), zod_1.default.any()).optional(),
});
//# sourceMappingURL=key.schema.js.map