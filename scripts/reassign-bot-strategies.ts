/**
 * Reassign Bot Strategies
 *
 * Distributes existing bots according to V2 strategy mix:
 * - ARBITRAGEUR: 10% (fiyat dengesizliklerini düzeltir)
 * - MARKET_MAKER: 15% (likidite sağlar)
 * - VALUE_HUNTER: 20% (fair value takibi)
 * - TREND_FOLLOWER: 15% (value hunter gibi davranır)
 * - RANDOM_TRADER: 40% (noise/volatilite katar)
 *
 * RUN: npx ts-node scripts/reassign-bot-strategies.ts
 */

import prisma from '../src/core/config/db';
import { BotStrategy } from '@prisma/client';

// Strategy distribution
const STRATEGY_DISTRIBUTION: { strategy: BotStrategy; percent: number }[] = [
  { strategy: 'ARBITRAGEUR', percent: 10 },
  { strategy: 'MARKET_MAKER', percent: 15 },
  { strategy: 'VALUE_HUNTER', percent: 20 },
  { strategy: 'TREND_FOLLOWER', percent: 15 },
  { strategy: 'RANDOM_TRADER', percent: 40 },
];

async function main() {
  console.log('=== Reassign Bot Strategies ===\n');

  // Get all bots
  const bots = await prisma.tradingBot.findMany({
    orderBy: { createdAt: 'asc' },
  });

  const totalBots = bots.length;
  console.log(`Total bots: ${totalBots}\n`);

  // Calculate counts for each strategy
  let startIndex = 0;
  const assignments: { strategy: BotStrategy; count: number; start: number; end: number }[] = [];

  for (const { strategy, percent } of STRATEGY_DISTRIBUTION) {
    const count = Math.round(totalBots * (percent / 100));
    assignments.push({
      strategy,
      count,
      start: startIndex,
      end: startIndex + count,
    });
    startIndex += count;
  }

  // Assign strategies
  for (const assignment of assignments) {
    const botsToUpdate = bots.slice(assignment.start, assignment.end);

    if (botsToUpdate.length === 0) continue;

    const ids = botsToUpdate.map(b => b.id);

    await prisma.tradingBot.updateMany({
      where: { id: { in: ids } },
      data: { strategy: assignment.strategy },
    });

    console.log(`${assignment.strategy}: ${botsToUpdate.length} bots`);
  }

  console.log('\n=== Summary ===');

  // Verify
  const counts = await prisma.tradingBot.groupBy({
    by: ['strategy'],
    _count: { id: true },
  });

  for (const c of counts) {
    console.log(`${c.strategy}: ${c._count.id}`);
  }

  console.log('\nBot strategies reassigned successfully!');
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
