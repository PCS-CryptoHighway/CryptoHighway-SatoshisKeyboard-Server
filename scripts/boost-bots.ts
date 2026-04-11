/**
 * Boost Bot Resources - Simple 10x
 *
 * 1. Multiply current USD balances by 10
 * 2. Give Gold based on their USD (USD / 10,000 = Gold amount)
 *
 * RUN: npx ts-node scripts/boost-bots.ts
 */

import { Prisma } from '@prisma/client';
import prisma from '../src/core/config/db';

const GOLD_USD_PRICE = 10000; // 1 Gold = $10,000
const USD_MULTIPLIER = 10; // 10x current balance

async function main() {
  console.log('=== Boost Bot Resources (10x USD + Gold) ===\n');

  // Get all bots with memoryCores
  const bots = await prisma.tradingBot.findMany({
    where: { isActive: true },
    include: {
      user: {
        include: { memoryCore: true },
      },
    },
  });

  console.log(`Found ${bots.length} active bots\n`);

  // Find Gold item
  const goldItem = await prisma.item.findFirst({
    where: { name: { contains: 'Gold', mode: 'insensitive' } },
  });

  if (!goldItem) {
    console.error('Gold item not found!');
    return;
  }

  console.log(`Gold item: ${goldItem.id}\n`);

  let totalUsdAdded = 0;
  let totalGoldAdded = 0;

  for (const bot of bots) {
    const memoryCore = bot.user.memoryCore;
    if (!memoryCore) continue;

    const currentUsd = Number(memoryCore.usdBalance);

    // Calculate boost amounts
    const usdToAdd = currentUsd * (USD_MULTIPLIER - 1); // Add 9x more (total 10x)
    const goldToGive = Math.max(1, Math.floor((currentUsd * USD_MULTIPLIER) / GOLD_USD_PRICE));

    // Update USD
    await prisma.memoryCore.update({
      where: { userId: bot.userId },
      data: {
        usdBalance: { increment: new Prisma.Decimal(usdToAdd) },
      },
    });

    // Add Gold
    await prisma.userItem.upsert({
      where: {
        user_item_unique_user_item: {
          userId: bot.userId,
          itemId: goldItem.id,
        },
      },
      create: {
        userId: bot.userId,
        itemId: goldItem.id,
        quantity: goldToGive,
      },
      update: {
        quantity: { increment: goldToGive },
      },
    });

    totalUsdAdded += usdToAdd;
    totalGoldAdded += goldToGive;
  }

  console.log('=== Summary ===');
  console.log(`Bots boosted: ${bots.length}`);
  console.log(`Total USD added: $${totalUsdAdded.toLocaleString()}`);
  console.log(`Total Gold added: ${totalGoldAdded}`);
  console.log('\nAll bots now have 10x USD and equivalent Gold.');
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
