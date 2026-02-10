"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runPortfolioSnapshot = void 0;
/**
 * Portfolio Snapshot Worker
 * Runs periodically to snapshot user Net Worth.
 */
const db_1 = __importDefault(require("../core/config/db"));
const pnl_service_1 = require("../features/pnl/pnl.service");
const runPortfolioSnapshot = async () => {
    console.log('Starting Portfolio Snapshot...');
    // Fetch all users with wallets
    // In production with millions of users, this should be batched or queue-based.
    const wallets = await db_1.default.wallet.findMany({
        select: { id: true, userId: true },
    });
    console.log(`Processing ${wallets.length} wallets...`);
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
                    // Handling unique constraint violation (if run twice in same hour/day?)
                    // Schema matches on snapshotDate (datetime).
                    // If we run efficiently, timestamp will differ.
                },
            });
            count++;
        }
        catch (error) {
            console.error(`Failed to snapshot wallet ${wallet.id}:`, error);
        }
    }
    console.log(`Portfolio Snapshot completed. Processed ${count}/${wallets.length}.`);
};
exports.runPortfolioSnapshot = runPortfolioSnapshot;
// If run directly
if (require.main === module) {
    (0, exports.runPortfolioSnapshot)()
        .then(() => process.exit(0))
        .catch(e => {
        console.error(e);
        process.exit(1);
    });
}
//# sourceMappingURL=portfolio.worker.js.map