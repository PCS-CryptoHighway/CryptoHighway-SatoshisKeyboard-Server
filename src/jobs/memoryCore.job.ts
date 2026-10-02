import prisma from '../core/config/db';
import logger from '../core/config/logger';
import { calculateCurrentNetWorth } from '../features/p1xelScore/p1xelScore.service';

export const processDailyMemoryCoreSnapshots = async () => {
  logger.info('memoryCore.job.snapshot.start');

  try {
    const memoryCores = await prisma.memoryCore.findMany({
      select: { id: true, userId: true },
    });

    if (memoryCores.length === 0) {
      logger.info('memoryCore.job.snapshot.no_memoryCores');
      return;
    }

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
            snapshotDate: new Date(),
          },
        });
        count++;
      } catch (err) {
        logger.error(`Failed to snapshot memoryCore ${memoryCore.id}`, { error: err });
      }
    }

    // Cleanup snapshots older than 90 days (Extended from 7 days to allow longer PnL history eventually)
    const cleanupDate = new Date();
    cleanupDate.setDate(cleanupDate.getDate() - 90);
    await prisma.memoryCoreSnapshot.deleteMany({
      where: {
        snapshotDate: { lt: cleanupDate },
      },
    });

    logger.info('memoryCore.job.snapshot.success', { count });
    return count;
  } catch (error) {
    logger.error('memoryCore.job.snapshot.error', { error });
  }
};
