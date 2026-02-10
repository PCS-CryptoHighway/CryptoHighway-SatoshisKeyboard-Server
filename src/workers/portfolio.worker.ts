/**
 * Portfolio Snapshot Worker
 * Runs periodically to snapshot user Net Worth.
 */
import prisma from '../core/config/db';
import { calculateCurrentNetWorth } from '../features/pnl/pnl.service';

export const runPortfolioSnapshot = async () => {
  console.log('Starting Portfolio Snapshot...');

  // Fetch all users with wallets
  // In production with millions of users, this should be batched or queue-based.
  const wallets = await prisma.wallet.findMany({
    select: { id: true, userId: true },
  });

  console.log(`Processing ${wallets.length} wallets...`);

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
          // Handling unique constraint violation (if run twice in same hour/day?)
          // Schema matches on snapshotDate (datetime).
          // If we run efficiently, timestamp will differ.
        },
      });
      count++;
    } catch (error) {
      console.error(`Failed to snapshot wallet ${wallet.id}:`, error);
    }
  }

  console.log(`Portfolio Snapshot completed. Processed ${count}/${wallets.length}.`);
};

// If run directly
if (require.main === module) {
  runPortfolioSnapshot()
    .then(() => process.exit(0))
    .catch(e => {
      console.error(e);
      process.exit(1);
    });
}
