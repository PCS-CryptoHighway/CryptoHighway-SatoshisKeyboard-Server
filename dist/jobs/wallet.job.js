"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.processDailyWalletSnapshots = void 0;
const db_1 = __importDefault(require("../core/config/db"));
const logger_1 = __importDefault(require("../core/config/logger"));
const library_1 = require("@prisma/client/runtime/library");
const processDailyWalletSnapshots = async () => {
    const now = new Date();
    const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    logger_1.default.info('wallet.job.snapshot.start', { time: todayStart.toISOString() });
    try {
        const wallets = await db_1.default.wallet.findMany();
        if (wallets.length === 0) {
            logger_1.default.info('wallet.job.snapshot.no_wallets');
            return;
        }
        const snapshotData = wallets.map(wallet => ({
            walletId: wallet.id,
            usdBalance: wallet.usdBalance,
            goldBalance: wallet.goldBalance ?? wallet.pcsBalance ?? new library_1.Decimal(0),
            pcsBalance: wallet.pcsBalance,
            snapshotDate: todayStart,
        }));
        const result = await db_1.default.walletSnapshot.createMany({
            data: snapshotData,
            skipDuplicates: true,
        });
        const cleanupDate = new Date();
        cleanupDate.setDate(cleanupDate.getDate() - 7);
        await db_1.default.walletSnapshot.deleteMany({
            where: {
                snapshotDate: { lt: cleanupDate },
            },
        });
        logger_1.default.info('wallet.job.snapshot.success', { count: result.count });
        return result.count;
    }
    catch (error) {
        logger_1.default.error('wallet.job.snapshot.error', { error });
    }
};
exports.processDailyWalletSnapshots = processDailyWalletSnapshots;
//# sourceMappingURL=wallet.job.js.map