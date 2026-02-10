"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.processDailyWalletSnapshots = void 0;
const db_1 = __importDefault(require("../core/config/db"));
const logger_1 = __importDefault(require("../core/config/logger"));
const pnl_service_1 = require("../features/pnl/pnl.service");
const processDailyWalletSnapshots = async () => {
    logger_1.default.info('wallet.job.snapshot.start');
    try {
        const wallets = await db_1.default.wallet.findMany({
            select: { id: true, userId: true },
        });
        if (wallets.length === 0) {
            logger_1.default.info('wallet.job.snapshot.no_wallets');
            return;
        }
        let count = 0;
        for (const wallet of wallets) {
            try {
                const netWorth = await (0, pnl_service_1.calculateCurrentNetWorth)(wallet.userId);
                await db_1.default.walletSnapshot.create({
                    data: {
                        walletId: wallet.id,
                        usdBalance: netWorth.usdBalance,
                        pcsBalance: 0,
                        goldBalance: 0,
                        inventoryUsdValue: netWorth.inventoryValue,
                        totalNetWorthUsd: netWorth.total,
                        snapshotDate: new Date(),
                    },
                });
                count++;
            }
            catch (err) {
                logger_1.default.error(`Failed to snapshot wallet ${wallet.id}`, { error: err });
            }
        }
        // Cleanup snapshots older than 90 days (Extended from 7 days to allow longer PnL history eventually)
        const cleanupDate = new Date();
        cleanupDate.setDate(cleanupDate.getDate() - 90);
        await db_1.default.walletSnapshot.deleteMany({
            where: {
                snapshotDate: { lt: cleanupDate },
            },
        });
        logger_1.default.info('wallet.job.snapshot.success', { count });
        return count;
    }
    catch (error) {
        logger_1.default.error('wallet.job.snapshot.error', { error });
    }
};
exports.processDailyWalletSnapshots = processDailyWalletSnapshots;
//# sourceMappingURL=wallet.job.js.map