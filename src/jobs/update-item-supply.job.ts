import cron from 'node-cron';
import prisma from '../core/config/db';
import logger from '../core/config/logger';

/**
 * Update Item Supply Stats
 * Aggregates UserItem quantities to determine circulating supply.
 * Runs nightly or on demand.
 */
export async function updateItemSupply(manualTrigger = false): Promise<{ updated: number }> {
  const jobId = `supply-update-${Date.now()}`;
  logger.info(`[SupplyJob] Starting supply update...`, { jobId, manualTrigger });

  try {
    // 1. Get all active items
    const items = await prisma.item.findMany({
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

      const aggregation = await prisma.userItem.aggregate({
        where: { itemId: item.id },
        _sum: { quantity: true },
      });

      const circulatingSupply = BigInt(aggregation._sum.quantity ?? 0);

      // 3. Update Item record
      await prisma.item.update({
        where: { id: item.id },
        data: {
          // @ts-ignore
          circulatingSupply,
          lastSupplyUpdateAt: new Date(),
        },
      });

      updatedCount++;
    }

    logger.info(`[SupplyJob] Completed. Updated ${updatedCount} items.`, { jobId });
    return { updated: updatedCount };
  } catch (error: any) {
    logger.error(`[SupplyJob] Failed: ${error.message}`, { jobId, error });
    throw error;
  }
}

// Register Cron Job (Runs at 00:00 every day)
// Only valid if this file is imported in the main server entry
const shouldRegisterItemSupplyJob = process.env.NODE_ENV !== 'test';

export const itemSupplyJob = shouldRegisterItemSupplyJob
  ? cron.schedule(
      '0 0 * * *',
      () => {
        updateItemSupply().catch(err => logger.error('[SupplyJob] Cron failed', err));
      },
      {
        // @ts-ignore
        scheduled: false, // Don't auto-start, let the server start it if needed
      },
    )
  : null;
