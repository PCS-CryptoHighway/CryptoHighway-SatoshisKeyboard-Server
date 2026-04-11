"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.setStrategyModeRequestSchema = exports.poolTransferRequestSchema = exports.setDistributionRequestSchema = exports.setWalletModeRequestSchema = exports.poolTransferCommandSchema = exports.fundsReservationCommandSchema = exports.transferOneToOneCommandSchema = exports.moneyCommandSchema = void 0;
const zod_1 = require("zod");
const client_1 = require("@prisma/client");
const decimalOrNumber = zod_1.z
    .union([
    zod_1.z.number().positive('amount must be greater than 0'),
    zod_1.z.instanceof(client_1.Prisma.Decimal).refine(d => d.greaterThan(0), 'amount must be greater than 0'),
])
    .transform(v => (v instanceof client_1.Prisma.Decimal ? v : new client_1.Prisma.Decimal(v)));
/** Memory Core deposit/withdraw command. */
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
/** Schema: Barbell Strategy Mode toggle */
exports.setStrategyModeRequestSchema = zod_1.z.object({
    body: zod_1.z.object({
        mode: zod_1.z.enum(['BARBELL', 'MISSION_FOLLOW'], {
            required_error: 'mode is required',
            invalid_type_error: 'mode must be BARBELL or MISSION_FOLLOW',
        }),
    }),
});
//# sourceMappingURL=wallet.schema.js.map