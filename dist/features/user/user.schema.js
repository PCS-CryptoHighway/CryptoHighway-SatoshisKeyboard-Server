"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.confirmationRequestSchema = exports.verificationRequestSchema = exports.updateUserCommandSchema = exports.updateUserSchema = exports.createUserCommandSchema = exports.createUserSchema = void 0;
const zod_1 = require("zod");
/** Kullanıcı oluşturma isteği/komutu şemaları. */
exports.createUserSchema = zod_1.z.object({
    body: zod_1.z.object({
        username: zod_1.z
            .string()
            .min(3, 'Username must be at least 3 characters')
            .max(30, 'Username must be at most 30 characters')
            .regex(/^[a-zA-Z][a-zA-Z0-9_.]*$/, 'Username must start with a letter and can only contain letters, numbers, underscores, and dots'),
        platform: zod_1.z.enum(['IOS', 'ANDROID', 'WEB'], {
            required_error: 'platform is required',
            invalid_type_error: 'Invalid platform value',
        }),
        avatarUrl: zod_1.z.string().url().optional(),
        name: zod_1.z.string().optional(),
    }),
});
exports.createUserCommandSchema = zod_1.z.object({
    id: zod_1.z.string().min(1),
    email: zod_1.z.string().email(),
    provider: zod_1.z.string(),
    identities: zod_1.z.record(zod_1.z.string(), zod_1.z.array(zod_1.z.string())),
    platform: zod_1.z.enum(['IOS', 'ANDROID', 'WEB'], {
        required_error: 'platform is required',
        invalid_type_error: 'Invalid platform value',
    }),
    username: zod_1.z
        .string()
        .min(3, 'Username must be at least 3 characters')
        .max(30, 'Username must be at most 30 characters')
        .regex(/^[a-zA-Z][a-zA-Z0-9_.]*$/, 'Username must start with a letter and can only contain letters, numbers, underscores, and dots'),
    avatarUrl: zod_1.z.string().url().optional(),
    status: zod_1.z.enum(['ACTIVE', 'INACTIVE']),
    isVerified: zod_1.z.boolean(),
    name: zod_1.z.string().optional(),
    birthDate: zod_1.z.date(),
});
/** Kullanıcı güncelleme isteği/komutu şemaları. */
exports.updateUserSchema = zod_1.z.object({
    body: zod_1.z
        .object({
        avatarUrl: zod_1.z.string().url().optional(),
        name: zod_1.z.string().optional(),
        roles: zod_1.z.array(zod_1.z.string()).optional(),
    })
        .strict(),
});
exports.updateUserCommandSchema = zod_1.z.object({
    id: zod_1.z.string().min(1),
    avatarUrl: zod_1.z.string().url().optional(),
    name: zod_1.z.string().optional(),
    roles: zod_1.z.array(zod_1.z.string()).optional(),
});
/** E-posta doğrulama/Onay şemaları. */
exports.verificationRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        email: zod_1.z.string().email(),
    }),
});
exports.confirmationRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        email: zod_1.z.string().email(),
        code: zod_1.z.string().length(6),
    }),
});
//# sourceMappingURL=user.schema.js.map