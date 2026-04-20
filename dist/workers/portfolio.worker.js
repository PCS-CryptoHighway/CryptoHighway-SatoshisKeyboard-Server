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
const logger_1 = __importDefault(require("../core/config/logger"));
const p1xelScore_service_1 = require("../features/p1xelScore/p1xelScore.service");
const runPortfolioSnapshot = async () => {
    logger_1.default.info('Starting Portfolio Snapshot...');
    // Fetch all users with memoryCores
    // In production with millions of users, this should be batched or queue-based.
    const memoryCores = await db_1.default.memoryCore.findMany({
        select: { id: true, userId: true },
    });
    logger_1.default.info(`Processing ${memoryCores.length} memoryCores...`);
    let count = 0;
    for (const memoryCore of memoryCores) {
        try {
            const netWorth = await (0, p1xelScore_service_1.calculateCurrentNetWorth)(memoryCore.userId);
            await db_1.default.memoryCoreSnapshot.create({
                data: {
                    memoryCoreId: memoryCore.id,
                    p1xBalance: netWorth.p1xBalance,
                    inventoryP1xValue: netWorth.inventoryValue,
                    totalNetWorthP1x: netWorth.total,
                },
            });
            count++;
        }
        catch (error) {
            logger_1.default.error(`Failed to snapshot memoryCore ${memoryCore.id}`, { error });
        }
    }
    logger_1.default.info(`Portfolio Snapshot completed. Processed ${count}/${memoryCores.length}.`);
};
exports.runPortfolioSnapshot = runPortfolioSnapshot;
// If run directly
if (require.main === module) {
    (0, exports.runPortfolioSnapshot)()
        .then(() => process.exit(0))
        .catch(e => {
        logger_1.default.error('Portfolio worker failed', { error: e });
        process.exit(1);
    });
}
//# sourceMappingURL=portfolio.worker.js.map