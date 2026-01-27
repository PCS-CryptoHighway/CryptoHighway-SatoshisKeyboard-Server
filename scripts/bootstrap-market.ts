/**
 * Bootstrap Market Setup
 *
 * Sets up realistic initial prices for game economy:
 * - Gold/USD: ~$10,000 (can range $7,500-$15,000)
 * - Items: 10-100 Gold each
 *
 * RUN: npx ts-node scripts/bootstrap-market.ts
 */

import { Prisma, MarketOrderStatus } from '@prisma/client';
import prisma from '../src/core/config/db';

// Fair values - items priced in Gold
const GOLD_USD_PRICE = 10000;

const ITEM_GOLD_PRICES: Record<string, number> = {
  gold: 1, // Base currency
  'speed master': 80, // Rare: 80 Gold (~$800k)
  speedmaster: 80,
  'fire master': 35, // Mid: 35 Gold (~$350k)
  firemaster: 35,
  onegetsu: 25, // Mid: 25 Gold (~$250k)
  fire: 12, // Common: 12 Gold (~$120k)
};

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

async function main() {
  console.log('=== Bootstrap Market Setup ===\n');
  console.log('Target: Gold/USD = $10,000, Items = 10-100 Gold\n');

  // 1. Cancel ALL open orders
  const cancelResult = await prisma.marketOrder.updateMany({
    where: {
      status: { in: [MarketOrderStatus.OPEN, MarketOrderStatus.PARTIAL] },
    },
    data: {
      status: MarketOrderStatus.CANCELLED,
      cancelledAt: new Date(),
    },
  });
  console.log(`Cancelled ${cancelResult.count} open orders\n`);

  // 2. Get all trade pairs
  const pairs = await prisma.tradePair.findMany({
    include: { baseItem: true, quoteItem: true },
  });

  console.log(`Found ${pairs.length} trade pairs\n`);

  // 3. Set prices for each pair
  for (const pair of pairs) {
    const itemName = pair.baseItem.name.toLowerCase();
    const itemGoldPrice = ITEM_GOLD_PRICES[itemName] || 20; // Default 20 Gold

    if (pair.quoteAsset === 'USD') {
      // USD pairs: Item Gold Price * Gold USD Price
      const usdPrice = itemGoldPrice * GOLD_USD_PRICE;

      // Add some randomness (±5%)
      const variance = usdPrice * 0.05;
      const finalPrice = Math.round(usdPrice + (Math.random() * variance * 2 - variance));

      await prisma.tradePair.update({
        where: { id: pair.id },
        data: {
          lastPrice: new Prisma.Decimal(finalPrice),
          high24h: new Prisma.Decimal(finalPrice * 1.02),
          low24h: new Prisma.Decimal(finalPrice * 0.98),
        },
      });

      console.log(`${pair.baseItem.name}/USD: $${finalPrice.toLocaleString()}`);
    } else if (pair.quoteAsset === 'ITEM' && pair.quoteItem?.name.toLowerCase().includes('gold')) {
      // Gold pairs: Direct Gold price
      const goldPrice = itemGoldPrice;

      // Add some randomness (±5%)
      const variance = goldPrice * 0.05;
      const finalPrice = Number((goldPrice + (Math.random() * variance * 2 - variance)).toFixed(2));

      await prisma.tradePair.update({
        where: { id: pair.id },
        data: {
          lastPrice: new Prisma.Decimal(finalPrice),
          high24h: new Prisma.Decimal(finalPrice * 1.02),
          low24h: new Prisma.Decimal(finalPrice * 0.98),
        },
      });

      console.log(`${pair.baseItem.name}/Gold: ${finalPrice} Gold`);
    }
  }

  console.log('\n=== Summary ===');
  console.log('Market prices have been reset to fair values.');
  console.log('Run boost-bots.ts next to give bots resources.');
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
