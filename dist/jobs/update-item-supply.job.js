"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.itemSupplyJob = void 0;
exports.updateItemSupply = updateItemSupply;
const node_cron_1 = __importDefault(require("node-cron"));
const db_1 = __importDefault(require("../core/config/db"));
const logger_1 = __importDefault(require("../core/config/logger"));
/**
 * Update Item Supply Stats
 * Aggregates UserItem quantities to determine circulating supply.
 * Runs nightly or on demand.
 */
async function updateItemSupply(manualTrigger = false) {
    const jobId = `supply-update-${Date.now()}`;
    logger_1.default.info(`[SupplyJob] Starting supply update...`, { jobId, manualTrigger });
    try {
        // 1. Get all active items
        const items = await db_1.default.item.findMany({
            where: { status: 'ACTIVE' },
            select: { id: true, name: true, itemCode: true },
        });
        let updatedCount = 0;
        for (const item of items) {
            // 2. Aggregate circulating supply (Sum of all UserItems)
            // Note: This excludes StoreItems if they are moved out of UserItems (implementation dependent).
            // If StoreItems are just UserItems with a flag, this captures them.
            // If StoreItems are separate, we might need to sum them too.
            // Assuming robust system: UserItem is source of truth.
            const aggregation = await db_1.default.userItem.aggregate({
                where: { itemId: item.id },
                _sum: { quantity: true },
            });
            const circulatingSupply = BigInt(aggregation._sum.quantity ?? 0);
            // 3. Update Item record
            await db_1.default.item.update({
                where: { id: item.id },
                data: {
                    // @ts-ignore
                    circulatingSupply,
                    lastSupplyUpdateAt: new Date(),
                },
            });
            updatedCount++;
        }
        logger_1.default.info(`[SupplyJob] Completed. Updated ${updatedCount} items.`, { jobId });
        return { updated: updatedCount };
    }
    catch (error) {
        logger_1.default.error(`[SupplyJob] Failed: ${error.message}`, { jobId, error });
        throw error;
    }
}
// Register Cron Job (Runs at 00:00 every day)
// Only valid if this file is imported in the main server entry
const shouldRegisterItemSupplyJob = process.env.NODE_ENV !== 'test';
exports.itemSupplyJob = shouldRegisterItemSupplyJob
    ? node_cron_1.default.schedule('0 0 * * *', () => {
        updateItemSupply().catch(err => logger_1.default.error('[SupplyJob] Cron failed', err));
    }, {
        // @ts-ignore
        scheduled: false, // Don't auto-start, let the server start it if needed
    })
    : null;
//# sourceMappingURL=update-item-supply.job.js.map