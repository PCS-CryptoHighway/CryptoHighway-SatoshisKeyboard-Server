/**
 * Portfolio Snapshot Worker
 * Runs periodically to snapshot user Net Worth.
 */
import prisma from '../core/config/db';
import { calculateCurrentNetWorth } from '../features/p1xelScore/p1xelScore.service';

export const runPortfolioSnapshot = async () => {
  console.log('Starting Portfolio Snapshot...');

  // Fetch all users with memoryCores
  // In production with millions of users, this should be batched or queue-based.
  const memoryCores = await prisma.memoryCore.findMany({
    select: { id: true, userId: true },
  });

  console.log(`Processing ${memoryCores.length} memoryCores...`);

  let count = 0;
  for (const memoryCore of memoryCores) {
    try {
      const netWorth = await calculateCurrentNetWorth(memoryCore.userId);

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
      console.error(`Failed to snapshot memoryCore ${memoryCore.id}:`, error);
    }
  }

  console.log(`Portfolio Snapshot completed. Processed ${count}/${memoryCores.length}.`);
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
