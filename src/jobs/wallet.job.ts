import prisma from '../core/config/db';
import logger from '../core/config/logger';
import { calculateCurrentNetWorth } from '../features/pnl/pnl.service';

export const processDailyWalletSnapshots = async () => {
  logger.info('wallet.job.snapshot.start');

  try {
    const wallets = await prisma.wallet.findMany({
      select: { id: true, userId: true },
    });

    if (wallets.length === 0) {
      logger.info('wallet.job.snapshot.no_wallets');
      return;
    }

    let count = 0;
    for (const wallet of wallets) {
      try {
        const netWorth = await calculateCurrentNetWorth(wallet.userId);

        await prisma.walletSnapshot.create({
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
      } catch (err) {
        logger.error(`Failed to snapshot wallet ${wallet.id}`, { error: err });
      }
    }

    // Cleanup snapshots older than 90 days (Extended from 7 days to allow longer PnL history eventually)
    const cleanupDate = new Date();
    cleanupDate.setDate(cleanupDate.getDate() - 90);
    await prisma.walletSnapshot.deleteMany({
      where: {
        snapshotDate: { lt: cleanupDate },
      },
    });

    logger.info('wallet.job.snapshot.success', { count });
    return count;
  } catch (error) {
    logger.error('wallet.job.snapshot.error', { error });
  }
};
