/**
 * Portfolio Snapshot Worker
 * Runs periodically to snapshot user Net Worth.
 */
import prisma from '../core/config/db';
import logger from '../core/config/logger';
import { calculateCurrentNetWorth } from '../features/p1xelScore/p1xelScore.service';

export const runPortfolioSnapshot = async () => {
  logger.info('Starting Portfolio Snapshot...');

  // Fetch all users with memoryCores
  // In production with millions of users, this should be batched or queue-based.
  const memoryCores = await prisma.memoryCore.findMany({
    select: { id: true, userId: true },
  });

  logger.info(`Processing ${memoryCores.length} memoryCores...`);

  let count = 0;
  for (const memoryCore of memoryCores) {
    try {
      const netWorth = await calculateCurrentNetWorth(memoryCore.userId);
      // Elde tutulan coinin canlı fiyatı yoksa net değer ÖLÇÜLEMEDİ: eksik
      // toplamı yazmak sahte bir PnL düşüşü üretirdi → bu tur görüntü yok.
      if (netWorth.offlineCoins.length > 0) {
        logger.warn('netWorth.snapshot.skipped.coinPriceOffline', {
          memoryCoreId: memoryCore.id,
          offlineCoins: netWorth.offlineCoins,
        });
        continue;
      }

      await prisma.memoryCoreSnapshot.create({
        data: {
          memoryCoreId: memoryCore.id,
          p1xBalance: netWorth.p1xBalance,
          inventoryP1xValue: netWorth.inventoryValue,
          totalNetWorthP1x: netWorth.total,
        },
      });
      count++;
    } catch (error) {
      logger.error(`Failed to snapshot memoryCore ${memoryCore.id}`, { error });
    }
  }

  logger.info(`Portfolio Snapshot completed. Processed ${count}/${memoryCores.length}.`);
};

// If run directly
if (require.main === module) {
  runPortfolioSnapshot()
    .then(() => process.exit(0))
    .catch(e => {
      logger.error('Portfolio worker failed', { error: e });
      process.exit(1);
    });
}
