"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.preRegistrationVerifyCommandSchema = exports.preRegistrationVerifySchema = exports.preRegistrationRequestSchema = void 0;
const zod_1 = require("zod");
const normalizedEmail = zod_1.z.string().trim().toLowerCase().email();
const hexToken = zod_1.z.string().regex(/^[0-9a-f]{64}$/i, 'Invalid token');
exports.preRegistrationRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        email: normalizedEmail,
    }),
});
exports.preRegistrationVerifySchema = zod_1.z.object({
    query: zod_1.z.object({
        email: normalizedEmail,
        token: hexToken,
        format: zod_1.z.enum(['json']).optional(), // ?format=json → JSON döndür
    }),
});
exports.preRegistrationVerifyCommandSchema = zod_1.z.object({
    email: zod_1.z.string().email(),
    token: zod_1.z.string(),
});
//# sourceMappingURL=pre-registration.schema.js.map