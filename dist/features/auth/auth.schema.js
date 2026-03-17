"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.loginSchema = exports.resetPasswordSchema = exports.checkUsernameSchema = exports.checkEmailSchema = exports.confirmVerificationSchema = exports.verifyRequestSchema = void 0;
const zod_1 = require("zod");
/**
 * Doğrulama kodu gönderme isteği şeması.
 */
exports.verifyRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        email: zod_1.z.string().email(),
    }),
});
/**
 * Doğrulama kodunu onaylama isteği şeması.
 */
exports.confirmVerificationSchema = zod_1.z.object({
    body: zod_1.z.object({
        email: zod_1.z.string().email(),
        type: zod_1.z.enum(['reset-password', 'signup', 'pre-verify']),
        code: zod_1.z.string().length(4),
    }),
});
exports.checkEmailSchema = zod_1.z.object({
    body: zod_1.z.object({
        email: zod_1.z.string().email(),
    }),
});
exports.checkUsernameSchema = zod_1.z.object({
    body: zod_1.z.object({
        username: zod_1.z.string().min(3).max(32),
    }),
});
exports.resetPasswordSchema = zod_1.z.object({
    body: zod_1.z.object({
        email: zod_1.z.string().email(),
        resetToken: zod_1.z.string(),
        password: zod_1.z
            .string()
            .min(8, 'Password must be at least 8 characters long')
            .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
            .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
            .regex(/\d/, 'Password must contain at least one number')
            .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special character'),
    }),
});
exports.loginSchema = zod_1.z.object({
    body: zod_1.z.object({
        email: zod_1.z.string().email(),
        password: zod_1.z.string().min(1),
    }),
});
//# sourceMappingURL=auth.schema.js.map