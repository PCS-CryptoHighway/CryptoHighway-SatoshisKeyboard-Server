"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fundsReservationCommandSchema = exports.transferOneToOneCommandSchema = exports.moneyCommandSchema = exports.linkSolanaWalletCommandSchema = exports.linkSolanaWalletRequestSchema = exports.createSolanaChallengeCommandSchema = exports.createSolanaChallengeRequestSchema = void 0;
const zod_1 = require("zod");
const client_1 = require("@prisma/client");
const base58Regex = /^[1-9A-HJ-NP-Za-km-z]+$/;
exports.createSolanaChallengeRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        publicKey: zod_1.z.string().min(1, 'public key is required'),
    }),
});
exports.createSolanaChallengeCommandSchema = zod_1.z.object({
    userId: zod_1.z.string().min(1, 'user id is required'),
    publicKey: zod_1.z.string().min(1, 'public key is required'),
});
exports.linkSolanaWalletRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        challengeId: zod_1.z.string().uuid(),
        publicKey: zod_1.z.string().regex(base58Regex, 'public key must be a valid base58 string'),
        signature: zod_1.z.string().min(32), // base64 string
        provider: zod_1.z.nativeEnum(client_1.SolanaWalletProvider).optional(),
    }),
});
exports.linkSolanaWalletCommandSchema = zod_1.z.object({
    userId: zod_1.z.string().min(1),
    challengeId: zod_1.z.string().uuid(),
    publicKey: zod_1.z.string().regex(base58Regex, 'public key must be a valid base58 string'),
    signature: zod_1.z.string().min(32),
    provider: zod_1.z.nativeEnum(client_1.SolanaWalletProvider).optional(),
});
const decimalOrNumber = zod_1.z
    .union([
    zod_1.z.number().positive('amount must be greater than 0'),
    zod_1.z.instanceof(client_1.Prisma.Decimal).refine(d => d.greaterThan(0), 'amount must be greater than 0'),
])
    .transform(v => (v instanceof client_1.Prisma.Decimal ? v : new client_1.Prisma.Decimal(v)));
exports.moneyCommandSchema = zod_1.z.object({
    userId: zod_1.z.string().min(1, 'user id is required'),
    currency: zod_1.z.nativeEnum(client_1.GameCurrency),
    amount: decimalOrNumber, // <— burada
    source: zod_1.z.enum(['BALANCE', 'RESERVED']).optional().default('BALANCE'),
});
exports.transferOneToOneCommandSchema = zod_1.z.object({
    fromUserId: zod_1.z.string().min(1, 'from user id is required'),
    toUserId: zod_1.z.string().min(1, 'to user id is required'),
    currency: zod_1.z.nativeEnum(client_1.GameCurrency),
    amount: decimalOrNumber, // <— burada
    source: zod_1.z.enum(['BALANCE', 'RESERVED']).optional().default('BALANCE'),
});
exports.fundsReservationCommandSchema = zod_1.z.object({
    userId: zod_1.z.string().min(1, 'user id is required'),
    currency: zod_1.z.nativeEnum(client_1.GameCurrency),
    amount: decimalOrNumber,
});
//# sourceMappingURL=wallet.schema.js.map