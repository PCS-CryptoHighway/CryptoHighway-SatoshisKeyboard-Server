import prisma from '../core/config/db';
import logger from '../core/config/logger';
import { Decimal } from '@prisma/client/runtime/library';

export const processDailyWalletSnapshots = async () => {
  const now = new Date();
  const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  logger.info('wallet.job.snapshot.start', { time: todayStart.toISOString() });

  try {
    const wallets = await prisma.wallet.findMany();

    if (wallets.length === 0) {
      logger.info('wallet.job.snapshot.no_wallets');
      return;
    }

    const snapshotData = wallets.map(wallet => ({
      walletId: wallet.id,
      usdBalance: wallet.usdBalance,
      goldBalance: (wallet as any).goldBalance ?? (wallet as any).pcsBalance ?? new Decimal(0),
      pcsBalance: wallet.pcsBalance,
      snapshotDate: todayStart,
    }));

    const result = await prisma.walletSnapshot.createMany({
      data: snapshotData,
      skipDuplicates: true,
    });

    const cleanupDate = new Date();
    cleanupDate.setDate(cleanupDate.getDate() - 7);
    await prisma.walletSnapshot.deleteMany({
      where: {
        snapshotDate: { lt: cleanupDate },
      },
    });

    logger.info('wallet.job.snapshot.success', { count: result.count });

    return result.count;
  } catch (error) {
    logger.error('wallet.job.snapshot.error', { error });
  }
};
