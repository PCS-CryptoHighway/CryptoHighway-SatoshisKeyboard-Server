import { PrismaClient } from '@prisma/client';
import { cancelMarketOrder } from '../src/features/marketplace/order/market.order.service';
import logger from '../src/core/config/logger';

const prisma = new PrismaClient();

async function main() {
  const cutoffTime = new Date(Date.now() - 60 * 60 * 1000); // 1 hour ago
  console.log(`Searching for OPEN orders created before ${cutoffTime.toISOString()}...`);

  const orders = await prisma.marketOrder.findMany({
    where: {
      status: 'OPEN',
      createdAt: {
        lt: cutoffTime,
      },
    },
    select: {
      id: true,
      userId: true,
      createdAt: true,
    },
  });

  console.log(`Found ${orders.length} orders to cancel.`);

  if (orders.length === 0) {
    console.log('No orders to cancel.');
    return;
  }

  let successCount = 0;
  let failCount = 0;

  for (const order of orders) {
    try {
      console.log(`Cancelling order ${order.id} (User: ${order.userId})...`);

      // We masquerade as the user to cancel their own order
      await cancelMarketOrder({
        orderId: order.id,
        userId: order.userId,
      });

      successCount++;
    } catch (error) {
      console.error(`Failed to cancel order ${order.id}:`, error);
      failCount++;
    }
  }

  console.log('------------------------------------------------');
  console.log(`Finished processing orders.`);
  console.log(`Success: ${successCount}`);
  console.log(`Failed: ${failCount}`);
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
