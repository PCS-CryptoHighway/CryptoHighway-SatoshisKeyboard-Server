"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.poolTransferRequestSchema = exports.setDistributionRequestSchema = exports.setWalletModeRequestSchema = exports.poolTransferCommandSchema = exports.fundsReservationCommandSchema = exports.transferOneToOneCommandSchema = exports.moneyCommandSchema = exports.linkSolanaWalletCommandSchema = exports.linkSolanaWalletRequestSchema = exports.createSolanaChallengeCommandSchema = exports.createSolanaChallengeRequestSchema = void 0;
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
/** Para çekme / yatırma komutu. currency kaldırıldı — cüzdan artık sadece USD tutuyor. */
exports.moneyCommandSchema = zod_1.z.object({
    userId: zod_1.z.string().min(1, 'user id is required'),
    amount: decimalOrNumber,
    source: zod_1.z.enum(['BALANCE', 'RESERVED']).optional().default('BALANCE'),
    pool: zod_1.z.nativeEnum(client_1.WalletPool).optional().default('MAIN'),
});
exports.transferOneToOneCommandSchema = zod_1.z.object({
    fromUserId: zod_1.z.string().min(1, 'from user id is required'),
    toUserId: zod_1.z.string().min(1, 'to user id is required'),
    amount: decimalOrNumber,
    source: zod_1.z.enum(['BALANCE', 'RESERVED']).optional().default('BALANCE'),
});
exports.fundsReservationCommandSchema = zod_1.z.object({
    userId: zod_1.z.string().min(1, 'user id is required'),
    amount: decimalOrNumber,
    pool: zod_1.z.nativeEnum(client_1.WalletPool).optional().default('MAIN'),
});
/** Schema: Havuzlar arası transfer (yalnızca ISOLATED modda) */
exports.poolTransferCommandSchema = zod_1.z.object({
    userId: zod_1.z.string().min(1, 'user id is required'),
    amount: decimalOrNumber,
    fromPool: zod_1.z.nativeEnum(client_1.WalletPool),
    toPool: zod_1.z.nativeEnum(client_1.WalletPool),
});
/** Schema: Cüzdan modunu değiştir */
exports.setWalletModeRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        mode: zod_1.z.enum(['CROSS', 'ISOLATED']),
        distributionType: zod_1.z.enum(['MANUAL', 'AUTOMATIC']).optional(),
    }),
});
/** Schema: Otomatik dağıtım yüzdeleri */
exports.setDistributionRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        distributions: zod_1.z
            .array(zod_1.z.object({
            pool: zod_1.z.nativeEnum(client_1.WalletPool),
            percentage: zod_1.z.number().int().min(0).max(100),
        }))
            .refine(arr => {
            const total = arr.reduce((sum, d) => sum + d.percentage, 0);
            return total === 100;
        }, { message: 'Distribution percentages must sum to 100' }),
    }),
});
/** Schema: Havuzlar arası manuel transfer */
exports.poolTransferRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        amount: decimalOrNumber,
        fromPool: zod_1.z.nativeEnum(client_1.WalletPool),
        toPool: zod_1.z.nativeEnum(client_1.WalletPool),
    }),
});
//# sourceMappingURL=wallet.schema.js.map