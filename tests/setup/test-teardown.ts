/* eslint-disable @typescript-eslint/no-var-requires */

const closeIfOpenRedisClient = async (client: any) => {
  if (!client || !client.isOpen) return;

  try {
    if (typeof client.quit === 'function') {
      await client.quit();
      return;
    }
    if (typeof client.close === 'function') {
      await client.close();
      return;
    }
    if (typeof client.disconnect === 'function') {
      client.disconnect();
    }
  } catch {
    // best-effort cleanup
  }
};

const closeQueueIfLoaded = async (modulePath: string, exportName: string) => {
  try {
    const resolved = require.resolve(modulePath);
    if (!require.cache[resolved]) return;

    const mod = require(modulePath);
    const queue = mod?.[exportName];
    if (queue && typeof queue.close === 'function') {
      await queue.close();
    }
  } catch {
    // best-effort cleanup
  }
};

afterAll(async () => {
  // Close Prisma singleton when used by tests.
  try {
    const prisma = require('../../src/core/config/db').default;
    if (prisma && typeof prisma.$disconnect === 'function') {
      await prisma.$disconnect();
    }
  } catch {
    // best-effort cleanup
  }

  // Close Redis clients when opened in tests.
  try {
    const redisModule = require('../../src/core/config/redis');
    await closeIfOpenRedisClient(redisModule.default);
    await closeIfOpenRedisClient(redisModule.subscriber);
    await closeIfOpenRedisClient(redisModule.publisher);
  } catch {
    // best-effort cleanup
  }

  // Close BullMQ queues only if they were already loaded in the current test runtime.
  await closeQueueIfLoaded('../../src/features/leaderboard/leaderboard.queue', 'leaderboardQueue');
  await closeQueueIfLoaded('../../src/features/notification/notification.queue', 'notificationQueue');
  await closeQueueIfLoaded('../../src/features/reward/reward.queue', 'rewardQueue');
  await closeQueueIfLoaded('../../src/features/marketplace/order/market.order.queue', 'marketOrderQueue');

  try {
    const resolved = require.resolve('../../src/features/bot/bot.queue');
    if (require.cache[resolved]) {
      const mod = require('../../src/features/bot/bot.queue');
      if (typeof mod.getBotQueue === 'function') {
        const queue = mod.getBotQueue();
        if (queue && typeof queue.close === 'function') {
          await queue.close();
        }
      }
    }
  } catch {
    // best-effort cleanup
  }
});
